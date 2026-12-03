export type Product = "signature" | "profile";

export type FieldKey =
  | "employeeNumber"
  | "fullName"
  | "position"
  | "department"
  | "email"
  | "phone"
  | "companyName";

export type TextField = {
  id: string;
  key: FieldKey;
  required: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  fontAssetId: string;
  fontSize: number;
  color: string;
  align: "left" | "center" | "right";
};

export type TemplateScene = {
  width: number;
  height: number;
  backgroundAssetId: string;
  fields: TextField[];
};

// Callers must resolve versioned, authorized internal IDs, never arbitrary URLs.
export type RenderAssetResolver = (assetId: string) => Promise<Buffer>;

export type RenderIssue = {
  code:
    | "invalid_scene"
    | "invalid_background"
    | "missing_required"
    | "missing_font"
    | "invalid_font"
    | "unsupported_glyph"
    | "text_overflow"
    | "render_failed";
  fieldId?: string;
  message: string;
};

export type RenderResult =
  | { ok: true; png: Buffer; width: number; height: number }
  | { ok: false; issues: RenderIssue[] };
