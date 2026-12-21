# Compressed art runtime audit

Status: **PASS**

This report is generated without starting Cocos Creator or the village service.

## Results

- Decoded images: 292
- Runtime image bytes: 9,721,352 (9.271 MiB)
- Six-frame guard strips: 40
- GuardArt contracts checked: 40
- Images retaining transparency: 275
- Encodings: `{('JPEG', 'RGB'): 12, ('PNG', 'P'): 265, ('PNG', 'RGBA'): 15}`

## Contracts checked

- Every image decodes successfully and keeps its adjacent `.meta` file.
- Every `guards/*_poses.png` remains six square frames with transparency.
- Every tower type from `Config.ts` has static, pose, and alternate rank resources.
- Weather plates remain 1280x720 RGB JPEGs.
- `yard/map_village.png` remains 1881x1254 and `yard/village_valley.png` remains 1200x720.
- No resource key or loading code was changed by the compression pass.

