import { describe, expect, it } from "vitest";
import { deflateRawSync } from "node:zlib";
import { parseImportFile } from "./import-parser";

function crc32(bytes: Buffer) {
  let crc = 0xffffffff;
  for (const byte of bytes) { crc ^= byte; for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0); }
  return (crc ^ 0xffffffff) >>> 0;
}
// Synthetic OOXML only. No corporate documents or real identities.
function zip(files: Record<string, string>): Buffer {
  const chunks: Buffer[] = [], directory: Buffer[] = []; let offset = 0;
  for (const [path, text] of Object.entries(files)) {
    const name = Buffer.from(path), raw = Buffer.from(text), data = deflateRawSync(raw), checksum = crc32(raw);
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20, 4); local.writeUInt16LE(8, 8); local.writeUInt32LE(checksum, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(name.length, 26);
    chunks.push(local, name, data);
    const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(8, 10); central.writeUInt32LE(checksum, 16); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(raw.length, 24); central.writeUInt16LE(name.length, 28); central.writeUInt32LE(offset, 42); directory.push(central, name);
    offset += local.length + name.length + data.length;
  }
  const central = Buffer.concat(directory), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(central.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, central, end]);
}
function workbook(extra: Record<string, string> = {}, twoSheets = false) {
  const sheet = '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>ID</t></is></c><c r="B1" t="inlineStr"><is><t>Nombre</t></is></c><c r="C1" t="inlineStr"><is><t>Correo</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>00012</t></is></c><c r="B2" t="inlineStr"><is><t>José</t></is></c><c r="C2" t="inlineStr"><is><t>jose@example.invalid</t></is></c></row></sheetData></worksheet>';
  return { filename: "people.xlsx", bytes: zip({
    "[Content_Types].xml": '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/></Types>',
    "xl/workbook.xml": `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Equipo" sheetId="1" r:id="rId1"/>${twoSheets ? '<sheet name="Altas" sheetId="2" r:id="rId2"/>' : ""}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>${twoSheets ? '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>' : ""}</Relationships>`,
    "xl/worksheets/sheet1.xml": sheet, ...(twoSheets ? { "xl/worksheets/sheet2.xml": sheet } : {}), ...extra,
  }) };
}
describe("bounded XLSX parser", () => {
  it("reads real OpenXML strings and maps Spanish/English ID headings", async () => {
    const parsed = await parseImportFile(workbook());
    expect(parsed.rows[0]).toEqual(["00012", "José", "jose@example.invalid"]);
    expect(parsed.defaultMapping).toEqual({ employeeNumber: 0, fullName: 1, email: 2 });
  });
  it("requires explicit choice among nonempty sheets", async () => {
    expect(await parseImportFile(workbook({}, true))).toMatchObject({ sheets: ["Equipo", "Altas"], headers: [], rows: [] });
    expect((await parseImportFile({ ...workbook({}, true), sheet: "Altas" })).rows).toHaveLength(1);
  });
  it("rejects cached formulas, macros and external relationships", async () => {
    for (const extra of [
      { "xl/worksheets/sheet1.xml": '<worksheet><sheetData><row r="1"><c r="A1"><f>WEBSERVICE("https://outside.invalid")</f><v>cached</v></c></row></sheetData></worksheet>' },
      { "xl/vbaProject.bin": "macro" },
      { "xl/_rels/workbook.xml.rels": '<Relationships><Relationship TargetMode="External" Target="https://outside.invalid"/></Relationships>' },
      { "xl/_rels/workbook.xml.rels": '<Relationships><Relationship TargetMode="&#69;xternal" Target="https://outside.invalid"/></Relationships>' },
    ] as Record<string, string>[]) await expect(parseImportFile(workbook(extra))).rejects.toThrow();
  });
  it("rejects sparse huge coordinates and ZIP expansion before row allocation", async () => {
    await expect(parseImportFile(workbook({ "xl/worksheets/sheet1.xml": '<worksheet><dimension ref="A1:XFD1048576"/><sheetData/></worksheet>' }))).rejects.toThrow(/2000/);
    await expect(parseImportFile(workbook({ "xl/sharedStrings.xml": "a".repeat(4 * 1024 * 1024 + 1) }))).rejects.toThrow();
  });
  it("rejects a huge single-cell dimension, not only ranges", async () => {
    await expect(parseImportFile(workbook({ "xl/worksheets/sheet1.xml": '<worksheet><dimension ref="XFD1048576"/><sheetData/></worksheet>' }))).rejects.toThrow(/2000/);
  });
});
