# Website pixel atmosphere and runtime orchestration

Scope: standalone website styling, animation and explanatory interaction. No cloud operations, Console changes, commits or publication.

## Changes

- Original grayscale ordered-dither gradient, rendered at a three-pixel scale. Smooth text-area attenuation replaces the earlier flat Hero.
- Seven staggered ASCII craft use perspective scaling, banking and radial character trails. Motion loops, pauses on request, suspends offscreen and has a static reduced-motion composition.
- The integration catalog becomes a layered runtime schematic: application/backend -> Hexagon control plane -> Sandbox fleet -> per-Sandbox Runtime/Harness/Agent -> scoped external models/tools -> durable events/artifacts returned to the product.
- Eleven Sandbox choices, nine Harness choices and nine external tool choices use locally served integration artwork in separate moving tracks. Duplicates are aria-hidden. Asset source/license notes remain in `website/assets/fleet`.
- Five steps can be explored by scroll on larger screens or buttons on any screen. Each step highlights the relevant boundary and explains Hexagon's role. Labels distinguish catalog alternatives from a live or universally supported combination.

## Actual checks

- `npm --prefix website run check`: passed for app.js, hero.js, runtime.js and server.mjs.
- Ego browser widths 1440 / 1024 / 768 / 390 / 320: document scroll width equals viewport width.
- Sticky scene was initially taller than some shorter viewports. After correction, 1440x900, 1024x900 and 1024x850 match their viewport height; 1024x800 falls back to a complete vertical layout.
- Scrolling through all five steps: observed map stage and active layer IDs 0, 1, 2, 3 and 4 respectively.
- Keyboard Enter on the tool-access step: correct selected step, map layer and explanation.
- Logo track transforms change across frames when the scene is visible. Pause holds transforms unchanged. Hero pause holds canvas pixels unchanged.
- Reduced-motion media change: both controls become paused and logo animation reports paused. Explicit Play overrides the default pause for the logo track.
- Loaded images: zero broken image assets observed.
- Desktop and mobile screenshots inspected. Mobile technical labels enlarged; desktop craft edge mask softened to avoid a hard crop through passing ships.

Browser emulation preference/visibility callbacks were awaited before recording their results. Immediate samples before callback delivery were not counted as results.

Visual evidence in `website/evidence`: pixel-hero-desktop.png, pixel-hero-moving.png, pixel-hero-mobile.png, runtime-desktop.png, runtime-mobile-top.png, runtime-mobile-map.png.

These checks cover the marketing website, not cloud execution or integration compatibility.
