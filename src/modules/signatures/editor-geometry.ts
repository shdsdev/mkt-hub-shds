import type { TemplateScene, TextField } from "./types";

export type CanvasRect = { left: number; top: number; width: number; height: number };
export type PointerPoint = { clientX: number; clientY: number };
export type ResizeEdge = "left" | "top" | "right" | "bottom" | "bottomRight";
export type Delta = { x: number; y: number };

const MIN_WIDTH = 24;
const MIN_HEIGHT = 16;

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}

export function canvasPoint(point: PointerPoint, rect: CanvasRect, scene: TemplateScene): { x: number; y: number } {
  const scaleX = scene.width / Math.max(1, rect.width);
  const scaleY = scene.height / Math.max(1, rect.height);
  return {
    x: clamp((point.clientX - rect.left) * scaleX, 0, scene.width),
    y: clamp((point.clientY - rect.top) * scaleY, 0, scene.height),
  };
}

export function moveTextField(field: TextField, delta: Delta, scene: TemplateScene): TextField {
  return {
    ...field,
    x: clamp(field.x + delta.x, 0, Math.max(0, scene.width - field.width)),
    y: clamp(field.y + delta.y, 0, Math.max(0, scene.height - field.height)),
  };
}

export function resizeTextField(field: TextField, edge: ResizeEdge, delta: Delta, scene: TemplateScene): TextField {
  let { x, y, width, height } = field;
  if (edge === "left") {
    const nextX = clamp(x + delta.x, 0, x + width - MIN_WIDTH);
    width += x - nextX;
    x = nextX;
  }
  if (edge === "top") {
    const nextY = clamp(y + delta.y, 0, y + height - MIN_HEIGHT);
    height += y - nextY;
    y = nextY;
  }
  if (edge === "right" || edge === "bottomRight") {
    width = clamp(width + delta.x, MIN_WIDTH, scene.width - x);
  }
  if (edge === "bottom" || edge === "bottomRight") {
    height = clamp(height + delta.y, MIN_HEIGHT, scene.height - y);
  }
  return { ...field, x, y, width, height };
}
