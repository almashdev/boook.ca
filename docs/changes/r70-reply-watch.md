# Change record: reply watch (REQ-108 in almash, CarmaCars REQ-1173, 2026-12-19)

| Migration | What | Source |
|---|---|---|
| 0079 reply watch | `app.reply_channel` (Live chat), `app.reply_event`, `app.reply_in`/`reply_out`, `app.reply_watch()` (one To do for a message with no reply in 10 minutes), `app.reply_channel_matrix()`, trigger `chat_message_reply_watch` | kit `sql/reply-watch.sql.tmpl` 0.37.0 |
| 0080 learn content | Admin guide section Reply channels | `npm run learn:migration` |

Code: job `reply-watch` every minute (`src/server/jobs/index.ts`), Admin > Reply channels (`src/app/admin/reply-channels`). Texts arrive on the shared line in the hub, not in this database.
