# Store pages, round two (REQ-120, REQ-136)

No migration. Schema marker unchanged.

- Privacy page (legal text, last updated January 2, 2027): names the AI services that read chat text (Cloudflare, Anthropic), the phone alert token and the app error reports. `store/privacy.json` says the same. Test: `tests/lint/privacy.test.ts`.
- App: dates from a moment show the Toronto day; a link that names a tab goes back to the tabs instead of adding a second copy; the review notes walk only what is live.
- Guides: none.
