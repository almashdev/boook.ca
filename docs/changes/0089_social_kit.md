# 0089 and 0090: The social plan runs on the kit (almash REQ-008, REQ-078)

**Why.** Owner rule (Dec 6): "Don't rebuild a feature everywhere it has to be used." The monthly social plan was built separately in each brand. It now lives once in `@almash/kit` (kit 0.43.1, `sql/social-plan.sql.tmpl` and `@almash/kit/social`), and Boook only configures it.

**What.** The kit template is copied unchanged into 0089. Boook sets its five hooks: `app.social_config` (the `social` setting of 0042: on, channels, posts per channel; the 20th; 18:00; the Boook hashtags; Sales, `/staff/social`), `app.social_compose` (the four themes of 0042 from the live places and cities, same words and links), `app.social_actor`, `app.social_who` and `app.social_after` (Sales' To do of 0042, closed once no draft is left). The kit adds a format and a time on each post and "write it again". TikTok posts are video. Every row of `app.social_post` is copied to `app.social_plan_post` with its id, state, decision and link; the migration stops if one is missing.

**Hub.** `app.internal_approvals` reads `app.social_approvals()` (role Sales, the month in the link). Decisions go through `staff_do social` as before.

**Staff.** `/staff/social` uses the kit's page and words; the app's Social plan page (server-driven) uses the kit's words and actions. "Write next month's plan" stays. The staff guide names the new buttons; 0090 carries the guide content.

**Backward compatible.** The door name `social` (read and do, with `generate`) and the job's `app.social_generate()` keep their names and shape, so the 0088 image works against this schema. 0042's `app.social_generate(date)` is replaced by the kit's `app.social_generate(jsonb)`. **Drop in the next release:** table `app.social_post` and function `app.social_post_guard()`.

Tests: `db/tests/19_every_brand.sql` (social plan, with the kit actions) and `db/tests/23_hub_bridge.sql`. Schema marker 0090.
