# Website: one request through the Hero fleet

## Scope

Standalone website presentation. No Console, brand master, backend behavior, cloud resource, commit or publication changes. The old independent runtime diagram is replaced with a catalog; its narrative moves into the Hero itself.

## Implementation

- One sticky Hero and one character-rendering Canvas carry the six chapters: Fleet, Request, Dispatch, Harness, Tools, Return.
- The example application request is "Review this release." Its backend owns fan-out into three independent Sessions/Runs and aggregation of authorized results.
- The same craft render function draws both the introduction and the units traveling from Hexagon to the E2B/Modal/Vercel Sandbox identities. Harness marks appear inside execution boundaries; tool marks appear at outbound call destinations. Return paths converge on the original product surface.
- Ordinary page scrolling controls positions continuously. Chapter buttons and the primary CTA are alternative navigation; a Skip link exits. No wheel/touch cancellation or live API request is introduced.
- Reduced motion, ambient pause, offscreen suspension and keyboard control are preserved. Hidden future layers are aria-hidden.

## Real verification

- `npm --prefix website run check`: passed (app.js, hero.js, runtime.js, server.mjs).
- Browser widths/heights 1440x1000, 1024x768, 768x1000, 390x844 and 320x740: no document horizontal overflow.
- Browser screenshot review covered initial Hero, dispatch in motion, Harness, tools and return; mobile tools/return and 1024px layout were also inspected.
- Initial mobile review exposed cramped Harness labels and header overlap. After correction, final heading-to-product gaps were 19.75px at 390x844 and 20.66px at 320x740. Decorative repeated Runtime text is omitted on narrow screens; chapter narration retains the Runtime responsibility.
- Mouse activation of Follow a request reached chapter 1, focused its chapter control and made the introductory copy inert.
- Keyboard Enter on Return reached chapter 5; the three result rows reached opacity 1 and the heading read Release review ready.
- Paused Canvas pixels remained identical across animation frames. Scrolling within Dispatch still changed the Canvas, verifying user-driven travel independent of ambient animation.
- Sampling progress .85 and .995 yielded chapter 5 in both cases, different Canvas frames, and Returning results... followed by Release review ready.
- Reduced-motion mode reported paused and retained the final result presentation.
- Loaded images: zero broken assets observed.

Screenshots: `website/evidence/journey-desktop-0.png` through `journey-desktop-5.png`, `journey-mobile-final-390.png`, `journey-mobile-final-320.png`, and `journey-1024.png`.

This is a marketing interaction demonstration, not fresh provider/Harness compatibility or real-cloud acceptance.
