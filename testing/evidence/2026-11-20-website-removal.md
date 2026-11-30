# Legacy website removal

- Removed the untracked `website/` directory from the Hexagon product checkout.
- Before removal, compared every website source/asset file against the standalone Haxegon-Website checkout: byte-identical except the intentionally independent README.md and package.json.
- Archived all old website/evidence files to `<website-checkout>/evidence/legacy-hexagon-website/` and verified identical bytes before removal. This archive is local and ignored by Git.
- Main package scripts, application code and tooling had no references to the legacy website directory.
- Added the standalone ownership boundary to the product AGENTS.md.
- No product behavior changed; no cloud/provider tests or production deployment performed. No commit made in the product repository.
