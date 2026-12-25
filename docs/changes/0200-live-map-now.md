# 0200: who is on the site now, asked every few seconds (REQ-112)

- `app.live_map_now()` (from the kit): only the open visits, one per person, with the id of the pin the whole map gives them, and a mark that moves when a lead or a stay comes in. The page then reads the whole map.
- `app.live_map(jsonb)` takes `part: "now"`. Who may read it is unchanged and checked first: Admin, Sales and Guest support, with the second step.
- `app.uploads_sweep` also deletes a picture of a bug report that no report names after eight days.
- Website and app: the site's route and the app's `GET /staff/live-map` are one handler (`src/server/live-map.ts`). The app's Visitors screen gets the address with its map. A person who may not see the map gets "not found".
- Bug reports: the site's `POST /api/bug-report` and the app's `POST /staff/bug-report` are the kit's route (`src/server/bug-report.ts`): 5 reports a minute and 60 pictures an hour a person. The form of older app builds still works.
- The app: the kit's bar at the top of every screen. Which screen has which buttons is in `apps/boook-native/src/bar-map.ts`.

Backward compatible: the site before this one never asks for the part.

`0201_learn_content` loads the words of the guides that changed with it.

Test: db/tests/60_live_map.sql, db/tests/75_uploads.sql, tests/smoke/run.ts (live map, bug report), apps/boook-native/src/bar-map.test.ts, apps/boook-native/src/named-box.test.ts. Schema marker 0201.
