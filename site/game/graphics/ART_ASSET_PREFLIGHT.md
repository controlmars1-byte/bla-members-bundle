# Original artwork intake
Keep WIP and approval records private. Use only original or owner-approved work; the person reviewing the art must confirm applicable licenses and likeness/logo rights before signing off. The offline preflight requires a rights classification and an opaque review reference (e.g. `art-023`), but cannot determine rights or authorize publication. Do not commit private reference records to a public tree.

| Asset | Accepted at preflight | Follow-up |
| --- | --- | --- |
| Head | Static self-contained GLB, 2 MiB, 6 mesh primitives, 6,000 triangles. Use an existing slot. | Existing head loader; obey [neck/orientation setup](HEAD_ASSETS.md). Preview swap, fallback and chase camera. |
| Kart | Static self-contained GLB, 2 MiB, 4 mesh primitives, 3,500 triangles. | Placeholder/procedural karts stay in use; there is no custom kart loader yet. Check mount points, camera clarity and repeat-instance performance before introducing one. |
| Graffiti | Static 8-bit RGBA PNG, 384 KiB, maximum 1,024 pixels per edge. | No decal is installed. When adding placement, keep art away from safety cues, openings and moving track pieces. Check contrast on a phone. |

Use hyphenated lowercase versioned basenames such as `crown-stencil-v1.png`, not paths or URLs. As an offline module, `preflightArtwork(entry, arrayBuffer)` returns measured stats or throws; metadata is `{ type, file, rights, reviewRef, slot? }`, with rights `original` or `owner-approved` and a slot only for heads. The validator checks containers, review metadata and first-pass budgets; still verify decoding, fit, and mobile draw calls/texture memory before accepting actual files. Do not enable an upload endpoint or install an asset based only on a preflight pass.

`node --test site/game/tests/asset-preflight.test.mjs` runs synthetic samples without installing any artwork.
