# Chrome Web Store beta listing draft

Name: MyVibe
Short description: Private writing tone suggestions and optional analysis of public Bluesky posts.

MyVibe helps you notice potentially hostile wording before posting. It offers suggestions without preventing you from expressing disagreement or criticism. The writing coach uses local heuristic analysis and may make mistakes.

Optional Bluesky analysis provides a private estimate from a limited public feed. You can remember an observed account and explicitly save aggregate score history locally. Public reputation badges, hosted AI and subscriptions are not part of this beta.

## Permission rationale
- storage: preferences, remembered account metadata and optional local history.
- Supported social site content scripts: read composer text and display local suggestions.
- public.api.bsky.app: user-requested public feed analysis and optional dashboard refresh.

## Manual acceptance before submission
- Test real logged-in composers on X, Reddit, Threads and Bluesky; verify typing, paste, dismissal, new drafts, navigation and disabled settings.
- Verify no draft network transmission using browser network inspection.
- Test fresh install and upgrade from development settings; ensure developer AI and OAuth routes are unavailable.
- Check keyboard navigation, zoom, contrast and screen reader labels.
- Confirm privacy policy and permission disclosures match the exact packaged commit.
- Capture actual beta screenshots and provide publisher contact and policy URL.
- Obtain publisher approval before submission.

Do not claim verified reputation, measured accuracy, or universal platform compatibility.
