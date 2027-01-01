# Third-party materials

This inventory records existing provenance; it does not grant a project license or certify trademark/redistribution rights. Project code is licensed under Apache-2.0 at the owner’s direction; retained third-party materials keep their original terms.

| Material | Local source / notice | Distribution treatment |
|---|---|---|
| iso-topology telemetry | [NexusFox88/iso-topology](https://github.com/NexusFox88/iso-topology/tree/414abd47/cmd/internal/telemetry), Apache-2.0 | Adapted Worker, checks and bindings in `tooling/telemetry`. See LICENSE. |
| Activepieces community action snapshots/adaptations | `third_party/activepieces/LICENSE`, `provenance.json`, `expansion/provenance.json` | Preserve notices and exact source hashes; enterprise paths excluded |
| Simple Icons | `apps/console/brands/SIMPLE-ICONS-LICENSE.md`, `README.md` | Preserve attribution/source record; trademarks remain upstream |
| Geist font | `apps/console/fonts/OFL.txt` | Preserve bundled license |
| Official product favicons/artwork | `apps/console/brands/README.md` | Source recorded; redistribution review still required, not inferred from download availability |
| Source workspace PostgreSQL | [PostgreSQL license](https://www.postgresql.org/about/licence/) and MIT package wrappers in [the workspace lockfile](tooling/workspace-db/package-lock.json) | Downloaded by npm on first workspace start. No database binary in either SDK. |
| npm dependencies | `package-lock.json` | Installed separately; inventory includes exact versions, integrity and recorded license metadata; metadata is not a legal audit |
| Harness recipes | `examples/harnesses/oci/*/Dockerfile` | Build recipes, not a blanket license to redistribute every upstream binary/image; review exact upstream artifact before publishing |

`npm run release:check` verifies retained Activepieces source hashes and generates a private inventory. Local builds preserve this file, retained source notices and provenance, and font/icon license files. Public release remains blocked until artwork review and artifact-specific review are completed. See [source survey](docs/saas-source-survey.md).

## Linux bootstrap distribution

The Linux installer includes compiled Hexagon code, original Hexagon interface artwork, the application snapshots and notices listed above, and fonts. The license files for Funnel Display, Inter and IBM Plex Mono accompany the font files in `apps/console/fonts/design-system`. This package uses the original terminal glyph in place of vendor favicons. It includes no npm dependency directories, PostgreSQL or Node binaries, BoxLite kernel, OCI layers or model weights.

At installation, the bootstrap fetches Node.js 24.8.0 from nodejs.org and @embedded-postgres/linux-x64 17.10.0-beta.17 from npm with pinned hashes. It installs production dependencies and the guest's Pi and Node packages using the two supplied npm lockfiles. BoxLite retrieves the Python image at its pinned manifest digest. Upstream components keep their respective terms and are installed on your machine. The optional offline bundle builder produces a separate artifact outside this distribution review.
