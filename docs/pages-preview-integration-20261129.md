# Sanitized Pages preview integration — 29 November 2026

Status: prepared locally; push, PR merge, Pages source/variable changes and deployment
require the owner's next approval. This document does not authorize them.

## Fixed scope and preserved evidence

- Corrected approved frontend: b749bc7e60fbe72f21f23800c089ca746efdc3c5.
- Current Dev: 13bc799e8b576628606f764da3e9381d0d9a3018.
- Current main: 86b3914ea8c06c709c3dc6a22e806facad24bbeb.
- Preparation branch: prep/pages-preview-integration-20261129.
- Both histories are already ancestors of the candidate. Source editorial data is
  unchanged. Preserve the original candidate, previous backups and evidence.
- The entire azure-function tree and deploy-azure-function.yml are identical to
  current Dev. No backend lockfile, implementation, Calendar parser, synchronization,
  timer or deployment-workflow change is part of this integration. The separately
  deployed backend package stays in place. Do not rerun the Azure deployment workflow.
  Dev's backend source is not being synchronized to that separately deployed package
  in this frontend release. A future backend change or manual Azure workflow run
  could overwrite it; reconcile the deployed patches in a separate approved backend
  operation before permitting either. Do not merge backend automation updates here.
- The 792-file preview and root artifacts exactly match the respective corrected
  Phase 2.1 inventories. Reuse run 46293364539 and the previous synthetic publishing,
  rollback/restoration and anonymous 404 evidence; these are not new live deployments.
- Current Pages remains branch-based, Dev / (root), no custom domain. The site URL
  stays https://micklehamchurch.github.io/website/ throughout this stage.

## Reviewed publishing changes

The existing build-content.yml filename is present on the default main branch, so
it can be dispatched with ref Dev after integration. Its new prepare_only mode builds
and retains the public artifact without deploying. Its recovery_run/manifest_sha256
mode restores a retained, verified artifact without rebuilding or committing content.
This avoids depending on a new workflow filename absent from the default branch.
The old request for a branch-based Pages build is removed. Artifact publication is
disabled unless PUBLIC_PAGES_ARTIFACT_ENABLED is exactly true. Explicit prepare_only
dispatch can build while that flag is false. Checkout is pinned to the event SHA.

Normal Admin publishing still writes approved source/media to Dev using the existing
GitHub App. Those App commits trigger the content workflow. Generated-file commits
use GITHUB_TOKEN and do not recursively trigger workflows; the same job publishes
the generated artifact. Workflow permissions permit that source commit and Pages
artifact deployment; the recovery job has contents:read. No Azure action, credential,
OIDC audience or function invocation is present in either publishing path.

Approved news, publications, People, Contacts and album media are selected from their
publication records. Draft-only derivatives are excluded. Static public assets use
the explicit allowlist. Private fields, unpublished records, identity bindings,
backend/build/test sources, operational documents, source maps and credentials are
rejected or omitted. Browser JavaScript required by the website is intentionally public.

Production validation now also runs for PRs targeting Dev. It builds/tests; it does
not deploy. Existing historical-test exclusions remain exactly as previously reviewed.

## Approval and deployment sequence

1. Recheck remote Dev/main against the SHAs above. If either moves, reconcile and
   revalidate before merging. Verify the PR's final diff contains no azure-function/**
   or deploy-azure-function.yml changes. Preserve the local backup references.
2. After approval, push only the preparation branch to micklehamchurch/website and
   open a PR targeting Dev. Require green checks, including the current production
   validation. Do not bypass branch protection or merge into main as part of this stage.
   Use the explicit approved GitHub repository URL; the local clone's origin push URL
   is intentionally disabled to prevent an accidental push into the preserved candidate.
3. Arrange a short content-publishing pause with the owner. Let existing Pages/content
   runs finish. Do not disable or invoke Azure timers, change permissions or stop the
   backend. Check Dev again immediately before the merge; a new writer commit requires
   reconciliation. Keep the old published site available while the artifact is prepared;
   a source switch has provider-dependent availability, so do not promise zero downtime.
4. Inspect the existing github-pages environment. Dev must already be permitted and
   any existing reviewer requirement must be satisfied. If additional permissions or
   protection changes are required, stop for separate approval. Preserve all protections.
   Read-only inspection in this preparation confirmed selected-branch rules already
   include both Dev and main. No environment-permission change is currently needed.
5. In repository Actions variables, set PUBLIC_PAGES_ORIGIN to
   https://micklehamchurch.github.io and PUBLIC_PAGES_ARTIFACT_ENABLED to false.
   Do not set the production origin, a CNAME or a custom domain.
6. In Settings > Pages > Build and deployment > Source, select GitHub Actions.
   Leave Custom domain empty. Do this immediately before merging, so the integration
   cannot run a fresh unsanitized branch-based build. Verify the retained public site.
7. Merge the reviewed PR into Dev through normal protection, preserving history.
   The artifact flag is still false, so the push does not deploy. Confirm the Azure
   workflow was not triggered. Its only push paths are azure-function/** and its own
   workflow file; neither may differ in this merge or generated source commits.
8. Dispatch .github/workflows/build-content.yml with ref Dev and inputs
   {"prepare_only":true,"recovery_run":"","manifest_sha256":""}.
   Use the workflow dispatch API if the UI reflects the older main-branch inputs.
   This is a build/retention run, not a Pages deployment. It may commit regenerated
   public projections on Dev; it cannot stage backend files. Record both event SHA
   and final generated-source HEAD from the run summary. Confirm the Dev HEAD remains
   current and all checks pass. Download public-pages-recovery from that successful run.
9. Independently verify its manifest digest, target, every file size/hash, full inventory,
   absence of extra/restricted files and actual Admin bundle startup. Compare its files
   to the reviewed local preview inventory. Investigate any difference before publishing.
   Record the successful run ID as PREPARED_RUN and its digest as PREPARED_MANIFEST.
   Retain a local copy before the 14-day Actions artifact expiry.
10. Set PUBLIC_PAGES_ARTIFACT_ENABLED to true. Dispatch the SAME workflow on Dev with
    {"prepare_only":false,"recovery_run":"PREPARED_RUN","manifest_sha256":"PREPARED_MANIFEST"}.
    Substitute the actual recorded values, not these labels. This publishes the exact
    verified sanitized preview artifact, without a rebuild or source/content write.
11. Verify the deployment URL is the existing /website/ URL. Signed out, read back
    every manifest file (including binary hashes) and restricted paths below. Check
    desktop/tablet/mobile navigation, Search, Bible, Feedback, Pews News and documents.
    Use the existing real owner session to verify sign-in, API/repository connection and
    People/Contacts/Albums image previews. Never use a real content edit as a smoke test.
12. With separate owner confirmation of synthetic test content if desired, verify the
    save -> App commit -> build -> artifact deploy -> public read-back publishing cycle.
    Earlier hosted mock/synthetic cycles are retained evidence, not a claim this live
    cycle has already passed. Do not add test editorial records without that approval.
    Resume normal publishing once read-back and owner checks pass. Record actual run
    links, final Dev SHA, artifact digest and deployment result. Main remains unchanged.

## Required restricted-path checks

Require HTTP status 404 with no redirect, login page, soft-404 HTTP 200 or private body:
azure-function/src/admin-identities.json, azure-function/src/index.js,
azure-function/host.json, azure-function/package-lock.json, _content/clergy.json,
_content/contacts.json, _content/news.json, _sync/google-calendar.json,
.github/workflows/deploy-azure-function.yml, scripts/public-site-files.txt,
package.json, package-lock.json, docs/pages-preview-integration-20261129.md,
test/clergy-sources.test.cjs and a draft-only route/media path selected without
displaying unpublished content. These paths remain exposed by the legacy live source
until the sanitized artifact replaces it; local checks do not assert live remediation.

## Rollback and restoration

Keep the workflow-based Pages source. Never revert to publishing the repository root.
Stop further publishing, record the failing run and verify the retained PREPARED_RUN
artifact is intact. Dispatch build-content.yml on Dev with prepare_only=false,
recovery_run=PREPARED_RUN and manifest_sha256=PREPARED_MANIFEST. The recovery job checks
same-repository successful build provenance, Dev branch, correct workflow path, current
Pages target, independently approved digest, all files and absence of extras before
deployment. It does not check out an old branch, rebuild, run writers or touch Azure.
Both jobs share the existing serial deployment concurrency group. Do not force-push.
Verify actual anonymous HTTP bytes and restricted 404s after rollback; workflow success
alone is insufficient. Restore a later candidate using the same independently verified
artifact process only after diagnosis. Retain the previous good run for the full window.

If the first build fails, do not deploy an unverified artifact. Keep writers paused and
the last site retained; diagnose without switching back to unsafe source publishing.
If the retained artifact expires, stop and use the retained local sanitized ZIP only
through an additionally reviewed upload/recovery route; do not accept unchecked URLs or
rebuild as a substitute for the recorded package. The local preview and root ZIPs are
distinct and target-bound. Never deploy the root artifact to /website/.

## Deferred work and limits

DNS, custom domain binding, root-domain frontend rollout, repository privacy, further
Azure/Entra changes and Azure migration are excluded. Calendar's pre-existing
missing-title compatibility problem and real limited-editor account testing remain
separate follow-ups. Backend health/authenticated preview validation and the three
additive domain configuration changes have already passed; do not repeat the backend
build or private-repository rehearsal. Root-domain real sign-in needs the later domain
cutover. The modified publishing workflow has passed local lint/review, but its new
prepare/recovery entrypoints still require verification in the approved GitHub run.

References:
https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow
https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
