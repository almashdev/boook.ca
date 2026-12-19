# Change record: upsell tip and Hide My Email note (REQ-103, CarmaCars REQ-1065 and REQ-1142, 2026-12-19)

| Migration | What | Source |
|---|---|---|
| 0083 learn content | Guest guide tip: weekly stay price and Hide My Email | `npm run learn:migration` |

Code: `src/lib/quote-nudge.ts` (two real quotes, kit `upsell`), `/api/quote` and the app's `GET /book/:id/quote` carry `nudge`; the stay form (web and native) shows it; `AppleRelayNote` under customer email fields. Kit 0.40.0. This brand's chat is a person-only inbox, so the kit chat instant reply is not wired here.
