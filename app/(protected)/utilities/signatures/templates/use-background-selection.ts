"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { resizeTemplateCanvas } from "@/modules/signatures/client";
import type { TemplateScene } from "@/modules/signatures";
import { getBackgroundSizeAction } from "./actions";

type Size = { width: number; height: number };
type SelectionInput = {
  scene: TemplateScene;
  onSceneChange: (scene: TemplateScene) => void;
  onMessage: (message: string) => void;
  onApplied: (assetId: string, size: Size) => void;
};

export function useBackgroundSelection(input: SelectionInput) {
  const current = useRef(input);
  const sequence = useRef(0);
  const [selecting, setSelecting] = useState(false);
  useLayoutEffect(() => { current.current = input; });
  useEffect(() => () => { sequence.current += 1; }, []);

  function cancelSelection() {
    sequence.current += 1;
    setSelecting(false);
  }
  async function selectBackground(assetId: string, verifiedSize?: Size) {
    const request = ++sequence.current;
    setSelecting(true);
    current.current.onMessage("Leyendo el tamaño del fondo…");
    try {
      const result = verifiedSize ? { ok: true as const, data: verifiedSize } : await getBackgroundSizeAction(assetId);
      if (request !== sequence.current) return;
      if (!result.ok) { current.current.onMessage(result.error); return; }
      const resized = resizeTemplateCanvas(current.current.scene, result.data.width, result.data.height);
      if (!resized.ok) { current.current.onMessage(`El fondo no se aplicó. ${resized.message}`); return; }
      current.current.onSceneChange({ ...resized.scene, backgroundAssetId: assetId });
      current.current.onApplied(assetId, result.data);
      current.current.onMessage(`Fondo aplicado con tamaño personalizado: ${result.data.width} × ${result.data.height} px.`);
    } catch {
      if (request === sequence.current) current.current.onMessage("No se pudo leer el fondo. Vuelve a seleccionarlo.");
    } finally {
      if (request === sequence.current) setSelecting(false);
    }
  }
  return { selectBackground, cancelSelection, selecting };
}
