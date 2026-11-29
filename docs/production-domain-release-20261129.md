# Production domain preparation — 29 November 2026

Historical Phase 1 plan. For the current frontend-only preview integration and
sanitized recovery procedure, use `pages-preview-integration-20261129.md`.
Do not follow this older plan's backend or standalone recovery-workflow steps.

Status: local preparation only. No remote change is authorised by this document.
Target: https://mickleham.church. Keep the existing personal Azure subscription,
Function App, storage, identities, GitHub App and API URL. Church123 is outside this migration.

## Source and recovery references

- Dev audited/fetched: `13bc799e8b576628606f764da3e9381d0d9a3018`.
- main audited/fetched: `86b3914ea8c06c709c3dc6a22e806facad24bbeb`.
- Local candidate: `release/production-domain-20261129` in `production-domain-preparation`.
- Backups: `backup/dev-before-domain-prep-20261129`, `backup/main-before-domain-prep-20261129`,
  `backup/reconciled-before-domain-implementation-20261129`.
- Reconciled history merge: `46a7c36842cc07bc667d5c5b2c23d75d15e3f025`.
- Prior readiness branch/commit remains separate: `b7a7df9c2429b9ed0a5c81dadc6af32ae9d1261d`;
  Phase 1 remediation `5a6127bcd5c0244fe36c15b3c10c22b983d6d74c` is retained in its original checkout.
- Dev/main originally diverged by 67/24 commits. Both are ancestors of this candidate.
  Latest Dev is authoritative for editorial `_content` and calendar `_sync` input.
  Main-only approved photograph, browser validator and photograph-provenance tests are retained.
  Main's safe Magazine paths, header reservation, shared script versioning and dependency fixes are retained.

## Local commands and artifact contract

Use Node 24 and the committed lockfiles. Run in a disposable checkout because existing tests rebuild files.

```sh
npm ci
npm ci --prefix azure-function
npm run build
node validate-production.cjs
npm test --prefix azure-function
node --test scripts/package-public-site.test.cjs scripts/public-site-seo.test.cjs
npm run build
node scripts/package-public-site.cjs build ../preview https://micklehamchurch.github.io /website/ > ../preview.json
node scripts/package-public-site.cjs verify ../preview https://micklehamchurch.github.io /website/
node scripts/package-public-site.cjs build ../production https://mickleham.church / > ../production.json
node scripts/package-public-site.cjs verify ../production https://mickleham.church /
node scripts/check-public-browser.cjs ../preview
PUBLIC_BROWSER_BASE_PATH=/ node scripts/check-public-browser.cjs ../production
```

Install Playwright Chromium for Linux CI; local evidence uses installed Edge.
The existing production validator intentionally excludes previously retired historical design snapshots;
this release does not change its exclusions. It is not equivalent to running every historical repository test.

Only the allowlist and narrowly validated published-record projections enter the artifact.
No repository-root upload is permitted. News, People, Contacts, Albums and Publications select approved
records and their bounded media paths. Pews image catalogues select publication-approved dates; Magazine
images use approved edition directories and a bounded sheet count. New arbitrary document categories fail
closed until explicitly reviewed and added. No recursive asset-directory publishing is used.
Generated projections strip private fields; source data is preserved. Internal/configuration/identity/test/
documentation/draft paths are absent. This does not erase material already in public Git history or caches.
Public PDFs and DOCX files retain approved original bytes; their editorial/privacy review remains a church decision.

Each target has separate canonicals, Open Graph URLs, robots.txt and 66-route sitemap.
Admin, Feedback, Search, redirects and error pages are excluded from the sitemap.
Do not deploy a preview manifest to the production target or the reverse.

## Approval gate 1 — hosted validation before changing existing publishing

1. Re-fetch and compare Dev/main against the recorded SHAs; reconcile any newer approved changes locally.
2. Review the exact candidate diff and local evidence. Authorise a new isolated branch push/PR separately.
3. Run the production validation workflow on GitHub's Ubuntu runner with full checkout history.
4. Rehearse the new workflow and recovery workflow in the separately approved church test repository,
   adjusting the exact repository/branch guard only in its isolated workflow. Use no production credentials.
5. Repeat actual anonymous HTTP read-back, status codes, every manifest route, authenticated image preview
   mocks, security probes, candidate → rollback → candidate and checksum verification.
6. Back up current Pages settings, variables, environment restrictions, deployment IDs and latest known-good
   sanitized artifact/manifest. Preserve offline copies beyond the workflow's 14-day recovery retention.
7. Decide whether the existing `/website/` URL may redirect when the custom domain is attached.
   A single Pages site cannot independently retain both hosts indefinitely; use an approved separate preview
   repository if an independent permanent preview is required. Do not claim local dual-path support prevents
   GitHub's custom-domain redirect behaviour.

## Approval gate 2 — existing personal Azure and real Admin validation

These are instructions only; no settings were changed during preparation.

1. Export current Function App configuration, authentication configuration and deployment package securely.
   Never place app settings or credentials in Pages artifacts, build logs or this repository.
2. Back up the existing Feedback storage blob and ETag securely. Retain the existing account/container/blob
   names, connection configuration, sessions, access policy and records. No data conversion or store reset
   is required: queries normalise `/website/...` and `/...` while existing records remain unchanged.
3. Authorise backend deployment separately. **Merging these Azure source changes into Dev can trigger the
   existing `deploy-azure-function.yml` workflow.** Coordinate its `azure-dev` environment approval before
   any merge; a source PR is not a deployment-free operation. Do not bypass branch/environment protection.
4. Deploy the authenticated image-preview handlers, Feedback dual-origin handling and Bible allowlist
   defaults before publishing the dependent Admin frontend. Retain previous package for rollback.
5. In Function App → API → CORS retain all approved existing origins and add exactly
   `https://mickleham.church` (no path or trailing slash). Keep `https://micklehamchurch.github.io`.
   Do not add `*`, localhost or credentialed wildcard access. Preserve current authentication and audiences.
6. If app setting `API_BIBLE_ALLOWED_ORIGINS` exists, retain its approved values and append
   `https://mickleham.church`; ensure it includes `https://micklehamchurch.github.io`.
   The source default cannot override an explicitly configured old value.
7. In the existing SPA app registration (client ID is in `admin/auth-config.mjs`), Authentication → SPA,
   add exactly `https://mickleham.church/admin/`; retain
   `https://micklehamchurch.github.io/website/admin/`. The current MSAL code derives this trailing-slash
   directory for both sign-in and sign-out. Do not add a Web-platform client secret.
8. Preserve the existing API registration/scope/audience, consent, tenant/identity bindings, GitHub App
   installation and access permissions. A frontend hostname change does not itself require a new API app,
   token, GitHub App or OIDC subject. Do not run the historical access-policy activation script as part of this release.
9. Verify genuine owner sign-in, permitted and prohibited limited-editor sections, unauthorised user denial,
   sign-out/object-URL cleanup, pending upload, saved People/Contacts/Albums image, save/publish/read-back,
   stale-head conflict, denial of internal/traversal image paths and no credentials in browser/network logs.
   Real Entra/Easy Auth/GitHub App integration is outstanding; mocks do not prove it.
10. Verify preflight and authenticated API reads from both real origins. Confirm Bible chapter/read-reporting,
    Calendar sync, preserved Feedback records and a separately approved labelled Feedback test record.
    Do not test by editing approved live editorial records without permission.

## Approval gate 3 — sanitized Pages preview before DNS routing

1. Obtain explicit approval for the existing Pages source switch and coordinated source integration.
2. Keep repository visibility public for this separate operation. Retain branch and environment protections.
3. Review `github-pages` environment allowed branches and reviewer access; it must permit Dev. Ensure token
   permissions for Actions artifacts/Pages and the existing generated-content commit are allowed.
4. Keep `PUBLIC_PAGES_ORIGIN=https://micklehamchurch.github.io`. Coordinate a short content-publishing
   pause. Change Pages source to GitHub Actions and set `PUBLIC_PAGES_ARTIFACT_ENABLED=true` together;
   dispatch `build-content.yml` on Dev. Never leave a long gap with legacy publication still requested.
5. Require successful build, verified manifest, upload registration, Pages deployment and retained recovery
   artifact. The workflow refuses stale Dev heads, unexpected working changes and wrong Pages targets.
6. Read back the actual signed-out `/website/` site and all 792 current manifest paths, expected binary hashes,
   genuine 404 probes, Search/Calendar/Bible/news/documents and real Admin save → build → deploy → read-back.
7. If any gate fails, pause. Do not give the DNS administrator a routing-change instruction.

## Approval gate 4 — domain cutover, only after all previous gates pass

The DNS administrator can add the generated organisation-verification TXT independently; do not fabricate
its value. Verify it in GitHub and retain it. Verification alone does not route traffic.

1. Record existing domain DNS/forwarding and TTL values, HTTPS state and rollback contact. Church123's
   own website/domain records remain untouched. If the new domain currently forwards to Church123,
   changing that new domain's routing requires explicit church approval.
2. Obtain approval for apex-only versus optional `www`. Only the apex has been prepared as an app origin;
   redirect `www` to the apex before authentication, rather than treating it as another application origin.
3. Add `mickleham.church` in Pages custom-domain settings **before** DNS routing. With Actions publishing,
   no CNAME artifact is required. Set `PUBLIC_PAGES_ORIGIN=https://mickleham.church`, dispatch the Dev
   content workflow and verify the production-target inventory. Custom-domain binding may redirect the
   GitHub preview URL; schedule this within the approved cutover window.
4. Ask DNS administrator to replace only conflicting apex web-hosting/forwarding records with GitHub
   Pages A records: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`.
   Optional IPv6: `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`,
   `2606:50c0:8003::153`. Optional www CNAME: `micklehamchurch.github.io` (no `/website/`).
   Preserve TXT verification, MX, SPF/DKIM/DMARC and all unrelated records. Do not use wildcard DNS.
5. Check authoritative and public DNS, Pages domain checks, certificate validity and HTTP → HTTPS redirect.
   Enable Enforce HTTPS when certificate provisioning completes; it can take up to 24 hours. Do not declare
   launch complete while TLS is invalid. Do not repeatedly remove/re-add domain settings as a routine fix.
6. Anonymous-read all production routes, images, CSS/JS, PDFs/DOCX, canonical/og:url, robots and sitemap;
   repeat restricted-path 404 checks. Verify real API/CORS/MSAL and authorised Admin publishing from apex.
7. Verify Church123 independently remains unchanged. Record deployment run, commit, target, manifest SHA,
   checksums and timestamps. Resume publishing only after successful real save → deploy → read-back.

## Rollback

1. Pause content writers and capture the failing run/manifest; do not reset branches or rewrite history.
2. For a content-only failure at the same target, dispatch `recover-public-pages.yml` on Dev using the recorded
   successful content-build `source_run` and independently retained `manifest_sha256`. It validates run provenance,
   target, inventory digest, every file size/hash and absence of extra files before upload/deploy.
3. Read back the actual deployed content anonymously, verify representative binary hashes and internal-path
   genuine 404s. A successful Actions result alone is insufficient. Restore the candidate only after diagnosis.
4. If returning from custom-domain production to the old preview, first coordinate restoration of the new
   domain's original routing/forwarding. Restore Pages custom-domain/target settings together and deploy the
   **preview** recovery manifest; a production manifest intentionally cannot be used as preview recovery.
5. Keep artifact publishing enabled. Do not roll back to unsafe repository-root Pages publishing or to Admin
   image code using raw GitHub URLs after the repository becomes private.
6. For backend failure, restore the approved prior Azure package/settings through the authorised deployment
   process. Preserve storage and Feedback records. The frontend recovery artifact contains the compatible
   authenticated preview client; if the preview API is unavailable, repair/restore a compatible backend.
7. Local recovery verification is not hosted rollback evidence for this revised candidate. Repeat hosted
   candidate → rollback → candidate with anonymous read-back before the real source/domain switch.

## Remaining release decisions

- Approval for isolated push/PR/Ubuntu checks and hosted rehearsal of this revised candidate.
- Approval for existing Azure deployment/CORS and Entra redirect additions, with real account validation.
- Approval for existing Pages artifact-source switch, environment protections and any preview redirect.
- Church approval for public document/personal-information content, release domain and DNS cutover window.
- Repository privacy and private-repository security entitlements remain a separate later approval/gate.

Sources checked 29 November 2026:
- https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site
- https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https
- https://learn.microsoft.com/en-us/azure/app-service/app-service-authentication-overview
