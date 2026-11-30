# Cross-repository privacy history cleanup — 2026-11-21

The user explicitly authorized rewriting all branches/tags and author metadata, including force pushes and changed commit hashes.

All three related repositories were rewritten and published with exact-old-SHA force-with-lease protection:
- NexusFox88/Hexagon: 0998e49765d803fe4cd9b22f2b4c529190b975cc; 1,376 current files and 1,631 reachable Git objects scanned.
- NexusFox88/hexagon-docs: 9c07f8b221907f50515e49315dea27906ab8b18e; 464 current files and 876 reachable Git objects scanned.
- NexusFox88/Haxegon-Website: 780d6a271d846f6e6a7f6d63b2f49c3563e69ffe; 79 current files and 191 reachable Git objects scanned.

Each case-insensitive scan passed. The scan includes current file names/content and all reachable blobs, trees and commit metadata. CI now fetches full history and runs the same scan. All three repositories had only main, no tags, no pull requests and no forks. Private original-history bundles and commit maps were retained outside repositories for recovery. No historical binary blobs contained the private identity; only text content was substituted.

Website: npm run check passed 9 tests; npm run build passed; 69 output assets passed identity scan. Cloudflare build 3bda3f50-4e86-49e4-a495-f7227798ecc2 succeeded. Active Worker version b8eeaf62-f46d-49d6-85a4-5ec38195a3d1 received 100 percent traffic. Both production domains returned final HTTP 200 for home, version metadata and blog source metadata. Website revision matched 780d6a2; blog source matched 9c07f8b. No rendered UI was changed.

Residual host-side limitation: GitHub still served an old unreferenced documentation object by pre-rewrite SHA. Repository-history cleanup does not establish server-side cache purging. A private GitHub Support request draft was prepared; submission requires the pending explicit user authorization. Old local checkouts must not merge their old history back into main. Preserve local work and apply it to clean history instead.

Final CI: all three public-identity workflows passed, including complete history scans. The product's existing deterministic workflow failed during npm ci with Invalid Version, before product tests; it is not reported as a pass. The original working checkout was not reset because it contains unrelated uncommitted work.

GitHub Support follow-up: the user authorized submission. Ticket #5038167 was successfully submitted for all three repositories on 2026-11-21. The portal shows Open, Normal priority: https://help.github.com/ticket/personal/0/5038167. Server-side purge is pending; submission does not prove removal.
