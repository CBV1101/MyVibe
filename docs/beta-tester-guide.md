# MyVibe beta tester guide

Use the candidate from a successful Beta package workflow on main. Download the myvibe-beta-candidate artifact, extract the outer artifact and the extension ZIP, then open chrome://extensions, enable Developer mode, and Load unpacked using the directory containing manifest.json. Disable older MyVibe installations first. Use a separate Chrome profile if possible.

Record the commit, browser version, platform, result and reproduction steps. Do not include private drafts, credentials or account identifiers in bug reports. Do not publish the test messages.

## Live platform checks
Repeat on X, Reddit, Threads and Bluesky using a real composer:
- Type "You are an idiot." Expect a compact warning.
- Replace with "I disagree with your argument." Expect no warning.
- Type "Your argument is ridiculous." Expect no negative score; advisory wording may appear.
- Paste a hostile draft, dismiss the coach, clear the editor and start a new hostile draft. Expect the coach to return.
- Navigate to a new composer and check dismissal does not carry over.
- Disable the coach for the platform and verify it stays hidden.
- Verify the panel does not obstruct the publish button at normal and 200% zoom.
- Inspect network requests while typing; no draft should be sent by MyVibe.

## Dashboard checks
- Analyze a public Bluesky handle; verify limited-feed and unverified labels.
- Check no individual draft score is displayed by the writing coach.
- Optional: demonstrate account control using your own account, then remove the public verification post.
- Track and explicitly save aggregate history, restore it in a second dashboard, then delete it and verify both tabs clear.
- Verify the developer AI and OAuth features are unavailable.

## Exit criteria
All four live platforms must pass core composer tests; any privacy leak, crash, persistent obstruction or unintended draft edit blocks release. Record failures before changing the candidate. Publisher approval, policy URL, screenshots and store submission remain separate gates.
