import { z } from "zod";
import type { TemplateScene } from "./types";

export const renderLimits = {
  maxDimension: 4096,
  maxPixels: 16_777_216,
  maxFields: 32,
  maxTextLength: 2000,
  maxBackgroundBytes: 10 * 1024 * 1024,
  maxFontBytes: 8 * 1024 * 1024,
  maxSvgBytes: 4 * 1024 * 1024,
  rasterTimeoutSeconds: 5,
} as const;

const dimension = z.number().int().min(1).max(renderLimits.maxDimension);
const field = z.object({
  id: z.string().min(1).max(100),
  key: z.enum(["employeeNumber", "fullName", "position", "department", "email", "phone", "companyName"]),
  required: z.boolean(),
  x: z.number().min(0).max(renderLimits.maxDimension),
  y: z.number().min(0).max(renderLimits.maxDimension),
  width: z.number().positive().max(renderLimits.maxDimension),
  height: z.number().positive().max(renderLimits.maxDimension),
  fontAssetId: z.string().min(1).max(200),
  fontSize: z.number().positive().max(512),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  align: z.enum(["left", "center", "right"]),
});

const sceneSchema = z.object({
  width: dimension,
  height: dimension,
  backgroundAssetId: z.string().min(1).max(200),
  fields: z.array(field).max(renderLimits.maxFields),
}).refine((scene) =>
  scene.width * scene.height <= renderLimits.maxPixels
  && new Set(scene.fields.map((entry) => entry.id)).size === scene.fields.length
  && scene.fields.every((entry) =>
    entry.x + entry.width <= scene.width && entry.y + entry.height <= scene.height),
);

export function validateScene(scene: unknown): TemplateScene | undefined {
  const result = sceneSchema.safeParse(scene);
  return result.success ? result.data : undefined;
}
