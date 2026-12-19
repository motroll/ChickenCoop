# Mobile modal layout

The project remains authored at 1280×720 with `fitHeight`. The central `Game.layoutResponsiveLayers()` method now owns modal and login root transforms.

- Landscape: a 1280×720 root stays at angle 0 and is scaled to the visible design rectangle with a 12-unit safety margin.
- Portrait: the root is rotated 90 degrees, treating the authored panel as 720×1280, then scaled to the visible portrait rectangle with the same margin. This keeps a panel inside the viewport instead of shrinking a landscape panel to the portrait width.

For a 375×812 frame, `fitHeight` exposes about 332×720 design units. The rotated root fits at about 0.43 scale, producing roughly 308×548 visible units and leaving the safe margin. A 812×375 landscape frame keeps the original wide layout at about 0.97 scale, so text and controls remain close to the desktop size.

Daily, cockfight, arena, report, workshop, album, adventure, manor and login screens all inherit this behavior because they are children of the shared dialog or login root. The gameplay world and HUD stay in their existing coordinate system; only modal roots rotate and scale. `tools/verify-mobile-layout.cjs` checks the two target frame calculations.

The portrait rotation is deliberate. Keeping the authored landscape panel unrotated would require a 0.25–0.28 scale on a 375px phone, making body text unreadable; rotating it uses the phone's full height and keeps modal controls usable.
