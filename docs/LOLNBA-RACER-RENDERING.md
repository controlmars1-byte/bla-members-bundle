# LOL NBA racer rendering handoff

The member lobby prepares the procedural rigs as soon as it builds the field. Full mode draws up to eight nearby opponents at full detail and twelve more at reduced detail. Light mode uses three and six. One instanced marker draw covers the remaining entrants. The field interpolates the same server positions in both modes. Switching graphics has no effect on physics, chat, qualification or rewards.

## Asset integration

After review, the asset integrator can call `field.installRacer(characterId, tier, rig)` from the lobby initialization in `site/game/main.js` for each available tier. Use the existing character IDs and the strings `full` and `far`. Keep these calls inside the module. No user-supplied model paths or new network interface are needed.

Supply a detached static Three group or mesh with the origin at the ground, the kart centred and facing positive Z. The loader owns the material and textures. The field clones geometry and bakes the visible meshes' transforms once. Each rig can have one to three opaque mesh parts, with a combined maximum of 6,000 triangles at full detail or 1,200 at distance. A rejected rig returns false and leaves the existing tier available. Keep each GLB under 2 MB and far textures at 256 pixels. Check file size, resources, textures and ownership before loading. This display adapter assumes a trusted, reviewed model.

The draft includes no external model files or unreviewed assignments. Profile the final assets with a 100-entrant field, items and effects before release. Aim below 100 draws and 120,000 triangles per frame. Check 60 FPS at full detail and at least 30 FPS in Light Mode on a physical phone separately from the browser tests.
