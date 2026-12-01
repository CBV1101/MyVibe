# MyVibe standalone beta acceptance

## Install the candidate
1. Open the repository Actions tab and select **Beta package**. Choose a successful run on main, not a pull request.
2. Download the myvibe-beta-candidate artifact. Extract the outer artifact, then verify the inner ZIP against its accompanying SHA-256 file (macOS: shasum -a 256 filename.zip; Linux: sha256sum -c filename.zip.sha256; Windows PowerShell: Get-FileHash filename.zip -Algorithm SHA256).
3. Extract the inner ZIP into a dedicated folder. In Chromium or Chrome open chrome://extensions, enable Developer mode, select Load unpacked, and select the folder containing manifest.json. Disable any older MyVibe development extension first.
4. Use a separate browser profile for testing. Do not publish test insults or share private account information.

## Live acceptance checklist
Record the browser version, extension version, main commit, platform and pass/fail for each check. Do not include real draft text, account identifiers, tokens or screenshots containing personal information in bug reports.

| Check | Expected |
|---|---|
| X, Reddit, Threads, Bluesky post and reply composers | Explicit personal attack triggers compact feedback; respectful disagreement does not |
| Dismiss and clear composer | Dismissed draft stays dismissed; new draft can trigger feedback |
| Rewrite | Nothing changes without explicit action; meaning preserved |
| Search, login and private-message composers | No coaching in excluded fields; report any unexpected activation |
| Global and platform opt-out | Feedback stops and preferences survive reload |
| Public Bluesky lookup | Private limited-feed estimate, not verified reputation |
| Archive import | Local analysis, no automatic upload |
| Data deletion | Confirmed deletion removes local records; cancellation preserves them |
| Unsupported sites | No injected coach |

Use synthetic drafts and never click Post or Send for test content. If a private-message composer is coached, treat it as a privacy blocker and stop testing that surface.

## Release gate
Automated fixture tests do not establish live compatibility. Record live results before wider distribution. Block release on unexpected draft transmission, unintended editing, private-field activation, data deletion failures or misleading public reputation claims. The standalone beta has no hosted AI, public badges, authenticated account service or paid subscriptions.

## Rollback
Disable or remove the extension in chrome://extensions. Use its data controls first if you want to delete local records explicitly. Reinstall only a previously verified candidate if needed. Report reproducible failures with sanitized steps.
