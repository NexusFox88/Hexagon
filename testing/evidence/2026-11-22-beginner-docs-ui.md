# Beginner documentation UI verification — 2026-11-22

Scope: local draft changes in the independent `NexusFox88/hexagon-docs` checkout, not a commit or deployment. Documentation changes comprise bilingual deployment and UI quickstart pages, homepages, directories, SDK handoff introductions, and Mintlify navigation.

## Observed results

- `npm run local -- status`: authenticated API ready, database ready, credentials ready and execution running at initial inspection.
- English Console: inspected Sandbox/E2B, model/Anthropic-compatible and Tool/Exa onboarding editors. Verified actual field labels and the `Verify and connect` action; did not submit new credentials or replace shared connections.
- UI execution reused existing enabled connections: E2B custom 2 GiB template, Pi 1.5.2, MiniMax-M3 via `https://api.minimaxi.com/anthropic`, Sandbox-local Exa search.
- User explicitly approved model and Exa credential delivery into the tutorial Sandbox before the successful submission. Initial auto-review refusal was not bypassed.
- Both requests submitted through API Playground's `Send request`, with the second entered through `Continue this session`. No SDK substituted for UI submission.
- First Run completed; Tool-call API reports a completed `search` operation. Artifact: 1,112 bytes, SHA-256 `2b80f7b7e1ae1a76f884ed042c97272a6c0d190dc9e9dc6f56e31fdf5296aa0c`.
- Second Run completed in the same Session, with no new external Tool call. Revised artifact: 1,580 bytes, SHA-256 `370a06685220dacc913c47d5b8f02c0ad4cb9b60c4f1de6b6630bdd8408a1a0b`. Contains original source and appended Next step section.
- Closed through `End conversation and release resources` and application-owned `Confirm and continue` dialog. Session state `closed`; matching delete resource operation `completed`. Both artifacts remained readable after closure.
- Chinese UI: switched through Settings → Language → 简体中文 and inspected Playground controls, including Sandbox 连接, 模型端点, 模型凭证交付, Agent 工具 and 发送请求. This did not repeat the cloud journey.
- Final Mintlify 4.3.74 `mint validate`: build and validation passed after wording refinements and preservation of existing homepage reading paths. Final `mint broken-links`: no broken links found. `git diff --check`: passed.
- Local Mintlify preview on port 3017: visually reviewed English UI quickstart and Chinese homepage; confirmed square sidebar selection, monochrome controls, two-stage entry points, and language selection in the site header. Checked rendered Chinese UI quickstart and English deployment headings. Both language navigation trees place deployment and UI quickstart before SDK integration.

## Limits and interruptions

The local control plane stopped twice during inspection. It was restarted using its existing workspace; no database or key reset. First failed submission occurred before a Session ID was returned and the Console did not show the tutorial task; subsequent successful Session IDs and all raw results are preserved privately. No other Sessions were cancelled or closed.

The UI artifact download button was clicked but the automation `download` event timed out. Artifact bytes were subsequently fetched via the authenticated artifact endpoint and inspected, so do not claim the browser download event was verified.

This is not a fresh operating-system installation, fresh provider-account onboarding, all-provider matrix, or a new SDK acceptance run. New connection editors were inspected but their credential-save/validation mutation was not repeated. Default E2B `base` template is not certified by the custom-template run.

Private IDs, Run JSON, Tool records, deletion operation and artifact copies are in `.local/evidence/beginner-ui-20261122/`. Do not publish these raw files or credentials. The standalone documentation repository remains uncommitted and unpublished.

## Authorized publication follow-up

The user subsequently authorized commit and publication. The original local checkout had diverged from rewritten remote history, so the 11-file beginner-doc change was applied to a fresh checkout of current remote main at `/tmp/hexagon-docs-beginner-release`. Existing remote project-identity paragraphs and page descriptions were retained. No old history was merged or force-pushed.

- Published commit: `e6976c87d5364ddfe7683a27186e3ffa20ba87da` in `NexusFox88/hexagon-docs`, main.
- Final merged build and validation passed after allowing Mintlify to write its local cache; initial sandboxed build encountered EPERM. Broken-links check passed, staged diff check passed, file and complete-history public identity checks passed.
- GitHub Public identity check completed successfully: https://github.com/NexusFox88/hexagon-docs/actions/runs/44978881036
- Mintlify automatic deployment showed Successful and linked the exact commit above; no manual update was needed.
- Browser inspected production `/en`, `/zh-CN`, and each language's `/start/install` and `/start/ui-quickstart`: expected titles, stage headings and navigation were present.
- Clicked Chinese sidebar deployment link; switched through the header language menu and waited for the English deployment title and English navigation to render. Chinese quickstart screenshot visually reviewed: monochrome ASCII header controls and square active sidebar selection.
- Browser task space subsequently disappeared before an extra English screenshot; no browser recovery space was created. Six page content checks and language-switch verification had already completed.
- Original publishing checkout remains untouched with its local draft and old history. The clean release checkout contains the committed remote-based result.
