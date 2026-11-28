# Progress

## 2026-11-28 — independent redirect system prepared

- Separate checkout at `C:\projects\Jeremiah-Arting-Links`; no AR project files changed.
- Preferred namespace already belongs to the authenticated personal account `jeremiahARTING`; no rename or second login needed. The same namespace cannot also be an organization. `arting` belongs to another user.
- Fiery registered disabled, with no production destination or permanent QR generated.
- Central configuration, branded home/fallback, artwork creation script, maintenance and backup instructions prepared.
- Verification: `node scripts/test.mjs` passed all configuration and redirect scenarios.

## 2026-11-28 — published and verified

- Repository: https://github.com/jeremiahARTING/jeremiaharting.github.io
- Website: https://jeremiaharting.github.io/ ; Fiery: https://jeremiaharting.github.io/fiery/
- GitHub Pages deployment run 46111646658 succeeded. Source: `main`, root; API confirms `https_enforced: true`.
- `node scripts/verify-public.mjs` passed: HTTPS 200 for home, Fiery, configuration, JavaScript and CSS; branded missing-artwork HTTP 404; live Fiery remains disabled with null destination.
- Downloaded published redirect script executed successfully with synthetic approved HTTPS destination in isolated JavaScript context. No test destination was published. This is script behavior verification, not a full browser or mobile test.
- Maintenance documentation and reproducible tests are included. Repository-local Git author uses GitHub's noreply address; no global Git settings changed.
- Production end-to-end redirect, browser/mobile visual QA, permanent QR generation and physical scan verification remain pending. No permanent QR generated until the approved destination is provided and verified.
- Re-test: `node scripts/test.mjs` and, while Fiery remains pending, `node scripts/verify-public.mjs`. The latter deliberately asserts Fiery is disabled; update that assertion when production is approved.
