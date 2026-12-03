# Signature Asset Detection and Gallery

## Approved scope

- Remove the asset-type dropdown. Detect PNG/JPEG backgrounds and TTF/OTF fonts from file content on the server, then apply existing structural validation.
- After uploading a background or explicitly selecting an existing one, read its pixel dimensions and apply them to the editor as a custom size.
- Preserve every text field's coordinates, dimensions, font size, and content. If a smaller background would leave any field outside the canvas, keep the current scene and show an actionable error.
- Do not automatically resize a scene when mounting the editor or reopening a saved template.
- Display backgrounds in a responsive gallery with complete, uncropped thumbnails, filenames, dimensions, selected state, and separate Use background and Delete buttons.
- Display fonts separately in compact cards with filename and format. Font uploads never change the background or scene dimensions.
- Keep organization-scoped private access, file limits, deletion confirmation, and server protection against deleting referenced assets.
- Preserve existing presets, manual dimensions, immutable publications, and Spanish UI copy.

## Data flow

1. The upload parser accepts a File without requiring a kind field. It bounds file size before reading the bytes, identifies the supported binary signature, and delegates validation to the existing validator.
2. The upload action returns the stored asset descriptor and background dimensions, when applicable. The upload component informs the editor of successful uploads while still refreshing the asset inventory.
3. The gallery uses authenticated asset URLs. Thumbnail load failures have a visible fallback; background dimension reads use the existing authorized action.
4. Upload and gallery selection share a single editor operation: resolve dimensions, reject outdated asynchronous results, validate field bounds, then atomically select the background and apply canvas dimensions.
5. Saved templates load their stored scene unchanged. Existing save/publication checks still require exact background dimensions.

## Error behavior

- Reject empty, unsupported, oversized, or structurally invalid files with existing readable error handling.
- Do not trust filename extensions or browser-provided MIME as proof of file type.
- Keep the current scene after selection errors or out-of-bounds dimensions.
- Keep selection and deletion separate; deleting a card must never select it.
- If uploading succeeds but applying its dimensions fails, retain the uploaded asset in the gallery and explain that it was uploaded but not applied.

## Verification

Parser tests cover signature detection and validation. Component tests cover automatic application, unchanged fields, gallery rendering, missing images, error states, deletion protection, stale responses, and saved-scene loading. Run targeted tests, typecheck, ESLint, full suite, production build, and the disposable database harness. Report the previously observed concurrent-publication integration failure separately if it recurs.
