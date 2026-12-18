# Change record: AI spend guard (REQ-107 in almash, CarmaCars REQ-861, 2026-12-18)

| Migration | What | Source |
|---|---|---|
| 0078 ai spend | `app.ai_served` (each paid AI call with its cost), `app.ai_spend_line` (alert US$20, stop US$40), `app.ai_served_add(jsonb)`, `app.ai_spend()` (one To do per line per Toronto month) | kit `sql/ai-spend.sql.tmpl` 0.34.1 |

Code: `src/server/ai-spend.ts` (guard and record), `src/integrations/llm/index.ts` passes them to the kit's `aiChat` (kit 0.35.0). The staff assistant is a person's call, so it is recorded and never paused; background AI work added later passes `background: true`.
