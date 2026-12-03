# Signature rendering proof

The internal rendering proof generates corporate signature/profile PNGs from a raster background, a positioned-field scene, and font file bytes. It is not yet the Utilities UI, an upload API, or a production worker.

## Run the proof

```powershell
pnpm exec vitest run src/modules/signatures/renderer.test.ts
pnpm exec tsx scripts/signature-render-proof.ts
```

The script writes `signature.png`, `profile.png`, `profile-circle.png`, and `report.json` under `%TEMP%\opencode\signature-render-proof`. The images are engineering specimens, not corporate designs. It also verifies that repeated renders match byte-for-byte and that an oversized name is blocked.

To exercise a licensed corporate TTF/OTF without installing it on the machine:

```powershell
pnpm exec tsx scripts/signature-render-proof.ts --font "C:\path\corporate.ttf" --out "C:\path\proof-output"
```

The default specimen font is Geist from the pinned Next package. That internal fixture path is development-only and may need updating with a Next upgrade; production rendering receives font bytes exclusively through an authorized asset resolver.

## Rendering decision

Use **fontkit to shape text into glyph outlines, then Sharp to composite the outlines over a raster background**.

- The same outlines determine measurement and final output.
- No font name lookup, system-font substitution, or global font registration.
- Accents, kerning, and supported glyph substitutions are taken from the uploaded font.
- Alignment accounts for ink overhang and advance width. Baselines use font metrics; explicit line breaks are supported.
- A missing character is reported rather than replaced with a missing-glyph box.
- A field that does not fit fails instead of truncating text or silently reducing the font.
- User text is never interpolated into SVG markup; only generated numeric paths and validated styles are used.

Sharp's built-in Pango `text.fontfile` path was also exercised successfully with the same specimen font. It would use a font-family description and filesystem font registration; the outline approach avoids that dependency and uses the same geometric representation for measurement/export. This is a portability/design choice, not a claim that Pango cannot render the font.

The future editor must request the authoritative server preview. The current proof compares repeated calls to the renderer; it does not claim an already-built browser editor has visual parity.

## Internal contract

`renderScene(scene, values, resolveAsset)` accepts immutable asset IDs and returns PNG bytes/dimensions or structured issues identifying invalid configuration, missing data/font, unsupported characters, and overflow.

`resolveAsset` is an internal trusted dependency returning already-authorized, bounded bytes. It must never resolve an arbitrary caller URL or filesystem path. Authentication and organization scoping belong at the future service/API boundary.

Backgrounds must be single-frame PNG/JPEG files whose dimensions and orientation already match the scene. Raw SVG is rejected before decoding. The upload pipeline will need to sanitize and rasterize SVG before it becomes a background asset; this feature is not implemented by the proof.

## Limits and remaining safety work

- Canvas: at most 4096 × 4096 and 16,777,216 pixels.
- Up to 32 fields; font size at most 512 pixels; at most 2000 UTF-16 code units per field.
- Background input at most 10 MiB; font input at most 8 MiB.
- Internally generated SVG at most 4 MiB.
- Sharp pixel-processing timeout: five seconds. This does not bound queue waiting, asset resolution, or synchronous font parsing.

**Do not expose this renderer directly to uploaded fonts yet.** Before production, isolate the whole font pipeline (parsing, shaping, bounding-box calculation, outline decoding, and SVG serialization) in a killable resource-limited worker/process, enforce concurrency, apply asset-download deadlines, and validate font/SVG uploads. The renderer has no network fetch or temporary font registration, but byte/scene limits are not a replacement for that isolation.

This proof accepts single-face TTF/OTF. Font collections, WOFF/WOFF2, variable-axis controls, automatic wrapping/shrinking, and color/bitmap emoji are not supported. Other scripts and real corporate fonts require acceptance testing. Reproducibility is within the locked renderer/runtime; cross-platform rasterization is not asserted.

## Acceptance before the full editor

- [ ] Test the actual corporate fonts and representative long employee names.
- [ ] Review text readability at native signature size and circular profile cropping.
- [ ] Isolate font processing and complete the private asset/upload boundary.
- [ ] Connect the editor to this renderer rather than a separately measured text layout.

Then implement private persistence, collaborator imports, template publishing, and recoverable background generation according to the approved plan.
