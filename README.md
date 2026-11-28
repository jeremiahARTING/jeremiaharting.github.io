# Jeremiah Arting — permanent artwork addresses

Public website: https://jeremiaharting.github.io/
Fiery: https://jeremiaharting.github.io/fiery/

Independent of all artwork implementation repositories. Buildless HTML, CSS and JavaScript; no installed dependencies, paid service, custom domain or QR subscription. GitHub Free requires this Pages repository to be public. The address is stable while the account, repository and GitHub Pages service remain available; no provider promises perpetual hosting. Do not rename the account/repository or remove existing artwork folders.

## Edit a destination

Edit `artworks.json` on GitHub or locally. For Fiery, set `destination` to the approved absolute HTTPS production URL and `enabled` to `true`. Cloudflare Pages and other HTTPS hosts are supported. Never use testing tunnels. Run `node scripts/test.mjs`, commit and push to `main`. Wait for the Pages deployment to succeed, then check the stable URL in a private browser window and on a phone. Changes take deployment/CDN propagation time.

## Temporarily disable

Set `enabled` to `false` and set `message` to a public visitor message. Keep the destination for later reuse. Commit and push. Visitors see the branded fallback. Configuration load failure also shows the fallback. A remote destination outage AFTER navigation cannot be detected by this static redirect; disable manually when an outage is known. No arbitrary URL query parameter can choose the redirect destination.

## Add an artwork

From the repository root, run `node scripts/add-artwork.mjs new-slug "Artwork title"`. This adds a disabled configuration entry and its permanent directory page. Add a link to `index.html`. Keep identifiers forever, even when artwork titles change. Enable with an approved destination as above. Run `node scripts/test.mjs`, commit and push. Verify the new public path before printing its QR.

## Restore a destination

Open GitHub's history for `artworks.json`, inspect the earlier version and copy the desired destination into the CURRENT configuration. Commit that focused change, preserving other artworks. Alternatively, revert the specific destination-change commit if it contains no unrelated changes. Deploy and verify again. Do not force-push history.

## Permanent QR codes

Only encode the stable HTTPS address, e.g. `https://jeremiaharting.github.io/fiery/`, never the current experience destination or preview URL. First verify the live HTTPS page and enabled redirect after production approval. Generate a static QR locally using a trusted tool (not a paid dynamic QR service). Export SVG and high-resolution PNG, use dark modules on white, retain at least four modules of quiet margin, and test a physical proof with multiple phones at the intended print size. Decode the exported QR to confirm the exact stable address. Retain the QR source and print files with the artwork records. No permanent QR has been generated while Fiery's production redirect is unverified.

## Back up and maintain

Clone with `git clone https://github.com/jeremiahARTING/jeremiaharting.github.io.git`. Periodically run `git fetch --all --tags` then `git bundle create backups/jeremiah-arting-links.bundle --all` after creating `backups/`. Store the bundle on another device/cloud location. Verify with `git bundle verify backups/jeremiah-arting-links.bundle`; restore with `git clone path/to/backup.bundle restored-links`. GitHub Download ZIP is a snapshot only, without history. Record Settings > Pages: deploy from `main` at `/` and enforce HTTPS. Backups do not automatically restore Pages settings or preserve the domain if account ownership is lost. Protect the GitHub account with 2FA and recovery codes.

## Redirect and hosting details

GitHub Pages serves real artwork directories with HTTP 200; JavaScript fetches central configuration with `cache: 'no-store'` and uses `location.replace`. No permanent 301/308 artwork redirect, meta-refresh target, service worker, external fonts, analytics or third-party runtime. GitHub controls static HTTP cache headers; edits can take time to propagate. JavaScript is required for automatic navigation. `/fiery/?preview=1` displays the current destination without automatic navigation. The home and 404 pages retain the artist brand. Test redirects locally with `node scripts/test.mjs`; this uses synthetic destinations and never changes Fiery's production configuration.
