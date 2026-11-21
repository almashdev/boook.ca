# Change records: R4 close and the R48 port (2026-11-20)

| Migration | What | Source |
|---|---|---|
| 0040 r4 close | The floating staff assistant (`app.assistant_ask`, `app.assistant_sources` over the staff guide, daily cap and on/off in the `assistant` setting, "Did this help?" kept, Admin read `assistant`); the Google Drive photo import for a property (`app.drive_import`, folder id from any Drive link, one import at a time a property, photos stored in name order with the first as cover, the outcome emailed to the person who started it). Both run behind adapters with fakes (`src/integrations/llm`, `src/integrations/drive`) | reference platform `f/assistant`, `s/assistant.ts`, `s/drive-import.ts`, 0760 (re-written for properties) |
