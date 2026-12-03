import { parse } from "csv-parse/sync";
import readXlsxFile from "read-excel-file/node";
import { fromBuffer } from "yauzl";
import type { ImportFile, ImportMapping, ImportField } from "./collaborator-types";
import { fail } from "./collaborators";

export const IMPORT_MAX_BYTES = 512 * 1024;
const MAX_ROWS = 2000, MAX_COLUMNS = 64, MAX_EXPANSION = 20 * 1024 * 1024;
export type ParsedImport = { sheets: string[]; selectedSheet?: string; headers: string[]; rows: string[][]; rowNumbers: number[]; defaultMapping: ImportMapping };
const aliases: Record<ImportField, string[]> = {
  employeeNumber: ["id", "employeenumber", "numero", "numerodeempleado", "noempleado", "numempleado", "idempleado", "legajo"],
  fullName: ["fullname", "name", "nombre", "nombrecompleto", "colaborador"],
  email: ["email", "correo", "correoelectronico", "emailaddress"],
  phone: ["phone", "telefono", "celular", "movil"],
  position: ["position", "puesto", "cargo"], department: ["department", "departamento", "area"],
  company: ["company", "empresa", "compania", "companycode"],
};
function defaultMapping(headers: string[]): ImportMapping {
  const mapping: ImportMapping = {};
  headers.forEach((header, index) => {
    const key = header.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
    for (const [field, names] of Object.entries(aliases)) if (names.includes(key) && mapping[field as ImportField] === undefined) mapping[field as ImportField] = index;
  });
  return mapping;
}

// Inspect actual decompressed bytes before the workbook parser allocates XML/rows.
// No extraction to disk, networking, macro loading, or formula/cached-value evaluation.
async function inspectArchive(bytes: Buffer): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    fromBuffer(bytes, { lazyEntries: true, validateEntrySizes: true, strictFileNames: true }, (error, zip) => {
      if (error || !zip) return reject(error ?? new Error("ZIP inválido"));
      let entries = 0, total = 0;
      const names = new Set<string>();
      const abort = (err: Error) => { zip.close(); reject(err); };
      zip.on("error", abort);
      zip.on("end", resolve);
      zip.on("entry", entry => {
        const name = entry.fileName;
        if (++entries > 128 || names.has(name) || entry.uncompressedSize > 4 * 1024 * 1024 || entry.generalPurposeBitFlag & 1 ||
          /(?:externalLinks|vbaProject|embeddings|activeX)/i.test(name) || (!name.endsWith("/") && !/\.(xml|rels)$/i.test(name))) {
          return abort(new Error("Libro no admitido: contenido activo, externo o límites excedidos."));
        }
        names.add(name);
        zip.openReadStream(entry, (err, stream) => {
          if (err || !stream) return abort(err ?? new Error("ZIP inválido"));
          const chunks: Buffer[] = []; let size = 0;
          stream.on("error", abort);
          stream.on("data", (chunk: Buffer) => {
            total += chunk.length; size += chunk.length;
            if (total > MAX_EXPANSION || size > 4 * 1024 * 1024) { stream.destroy(); abort(new Error("El libro excede el límite de expansión ZIP.")); }
            else chunks.push(chunk);
          });
          stream.on("end", () => {
            let xml: string;
            try { xml = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)); }
            catch { return abort(new Error("Libro no admitido: utiliza XML UTF-8.")); }
            if (xml.includes("\0")) return abort(new Error("Libro no admitido: utiliza XML UTF-8."));
            const decoded = xml.replace(/&#(x[0-9a-f]+|\d+);/gi, (_, code: string) => {
              const point = code[0].toLowerCase() === "x" ? parseInt(code.slice(1), 16) : Number(code);
              return point <= 0x10ffff ? String.fromCodePoint(point) : "";
            });
            if (/<!DOCTYPE|<!ENTITY|<\s*(?:[\w.-]+:)?f(?:\s|\/?>)|TargetMode\s*=\s*["']External|macroEnabled|vbaProject/i.test(decoded)) {
              return abort(new Error("No se admiten fórmulas, macros ni referencias externas."));
            }
            if (/worksheets\/.*\.xml$/i.test(name)) {
              let cells = 0;
              for (const match of xml.matchAll(/<(?:[\w.-]+:)?(?:c|row)\b[^>]*\br\s*=\s*["']([^"']+)["']/g)) {
                const reference = /^([A-Z]*)(\d+)$/.exec(match[1]);
                if (!reference) return abort(new Error("Referencia de celda no admitida."));
                const column = [...reference[1]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
                if (+reference[2] > MAX_ROWS + 1 || column > MAX_COLUMNS || ++cells > (MAX_ROWS + 1) * (MAX_COLUMNS + 1)) return abort(new Error("Máximo 2000 filas y 64 columnas por hoja."));
              }
              // A huge dimension alone can trigger a sparse allocation in spreadsheet parsers.
              for (const match of xml.matchAll(/\bref\s*=\s*["']([^"']+)["']/g)) {
                for (const part of match[1].split(/[:\s]+/)) {
                  const reference = /^([A-Z]+)(\d+)$/.exec(part);
                  if (!reference) return abort(new Error("Referencia de celda no admitida."));
                  const column = [...reference[1]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
                  if (+reference[2] > MAX_ROWS + 1 || column > MAX_COLUMNS) return abort(new Error("Máximo 2000 filas y 64 columnas por hoja."));
                }
              }
            }
            zip.readEntry();
          });
        });
      });
      zip.readEntry();
    });
  });
}
export async function parseImportFile(file: ImportFile): Promise<ParsedImport> {
  if (!Buffer.isBuffer(file.bytes) || !file.bytes.length || file.bytes.length > IMPORT_MAX_BYTES) fail("El archivo debe contener datos y no superar 512 KB.");
  const extension = file.filename.split(".").pop()?.toLowerCase();
  let sheets: { name: string; rows: unknown[][]; rowNumbers?: number[] }[];
  try {
    if (extension === "csv") {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(file.bytes);
      const delimiter = text.split(/\r?\n/, 1)[0].includes(";") ? ";" : ",";
      // csv-parse's non-columns overload does not reflect `info: true`.
      const records = parse(text, { bom: true, delimiter, skip_empty_lines: true, max_record_size: 32768, relax_column_count: false, info: true }) as unknown as { record: string[]; info: { lines: number } }[];
      sheets = [{ name: "CSV", rows: records.map(r => r.record), rowNumbers: records.map(r => r.info.lines) }];
    } else if (extension === "xlsx") {
      await inspectArchive(file.bytes);
      const workbook = await readXlsxFile(file.bytes, { parseNumber: value => value, trim: true });
      sheets = workbook.map(s => ({ name: s.sheet, rows: s.data }));
    } else fail("Solo se admiten archivos CSV UTF-8 y Excel .xlsx; no .xls ni .xlsm.");
    for (const sheet of sheets) {
      if (sheet.rows.length > MAX_ROWS + 1 || sheet.rows.some(row => row.length > MAX_COLUMNS)) fail("Máximo 2000 filas y 64 columnas por hoja.");
    }
    sheets = sheets.filter(s => s.rows.some(r => r.some(v => v !== null && v !== "")));
    if (!sheets.length || sheets.length > 16) fail("El libro está vacío o contiene demasiadas hojas.");
    const names = sheets.map(s => s.name);
    const selected = file.sheet ? sheets.find(s => s.name === file.sheet) : sheets.length === 1 ? sheets[0] : undefined;
    if (file.sheet && !selected) fail("La hoja seleccionada no existe.");
    if (!selected) return { sheets: names, headers: [], rows: [], rowNumbers: [], defaultMapping: {} };
    const strings = selected.rows.map(row => row.map(value => {
      if (value === null || value === undefined) return "";
      if (typeof value !== "string") fail("Solo se admiten celdas de texto o números, no fechas ni valores especiales.");
      if (value.length > 2000 || /^\s*[=@]/.test(value) || /^\s*[+-](?!\d[\d\s().-]*$)/.test(value)) fail("No se admiten fórmulas ni celdas de más de 2000 caracteres.");
      return value.trim();
    }));
    const headers = strings[0];
    if (!headers?.length || new Set(headers).size !== headers.length || headers.some(h => !h)) fail("Los encabezados deben ser únicos y no estar vacíos.");
    const retained = strings.map((cells, index) => ({ cells, row: selected.rowNumbers?.[index] ?? index + 1 })).slice(1).filter(r => r.cells.some(Boolean));
    return { sheets: names, selectedSheet: selected.name, headers, rows: retained.map(r => r.cells), rowNumbers: retained.map(r => r.row), defaultMapping: defaultMapping(headers) };
  } catch (error) {
    if (error instanceof Error && error.name === "SignatureError") throw error;
    fail(error instanceof Error && /(?:fórmulas|Libro no|Máximo|límite|Referencia)/.test(error.message) ? error.message : "No se pudo leer el archivo. Revisa su formato y contenido.");
  }
}
