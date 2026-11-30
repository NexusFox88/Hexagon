# Website: embedded Agent fleet and ASCII motion

Scope: standalone `website/` marketing site. No Console, runtime, cloud-provider operations, brand master changes, commits or publication.

## Implemented

- Monochrome full-viewport canvas with original character-rendered dual-wing craft, multiple execution units, finite eighteen-second arrival/formation motion, pause/resume/replay and reduced-motion handling.
- Headless API and embedding moved into the hero and primary CTA.
- Interactive developer-tool, research-workspace and operations examples: your UI -> your backend -> Hexagon API -> multiple Sandbox/Agent/Harness/tool combinations. Assets identify nesting and tool calls, with light-scheme grayscale treatment and local provenance/license notes.
- Example actions only show illustrative results. No network API submission or cloud resource creation occurs. Exact integration combinations are not represented as verified by this UI test.

## Actual checks

- `npm --prefix website run check`: passed (JavaScript and static-server syntax).
- `npm test -- testing/source-language.test.ts`: failed; all 82 reported violations are in the already-modified `docs/product/coverage.json`. No website files were reported. The unrelated documentation file was not changed.
- Ego browser at widths 1440, 1024, 768, 390 and 320: document scroll width equals viewport width, and no embedded-flow element extends past the right viewport edge.
- Visually inspected desktop hero, full desktop embedding section, mobile hero and mobile product sample. Adjusted mobile craft scale and caption placement to separate the diagram from its API path.
- Mouse activation of the developer example: correct selected unit and illustrative review result.
- Keyboard ArrowRight selection to research, Enter activation, and operations selection/activation: correct selected unit and distinct results.
- Animation changes canvas pixels while running; paused canvas remains unchanged across animation frames. Reduced-motion preference yields the settled frame and Replay control.
- Existing Python SDK tab and clipboard action: status reports `Copied to clipboard.`
- Loaded images: no broken images observed.

An initial input check performed while mobile device emulation was enabled mis-targeted coordinates. It was not counted as passing; interactions were repeated using keyboard input and native browser dimensions, then mouse activation was separately verified.

Screenshots: `website/evidence/fleet-hero-1440.png`, `fleet-hero-390.png`, `fleet-embed-1440.png`, `fleet-embed-390.png`.

These are website presentation and interaction checks, not real-cloud product acceptance.
- Full animation completion was observed after reload: `Replay fleet`, `aria-pressed=true` at its finite endpoint.
