-- 0092: cookie jar game (almash REQ-111 = CarmaCars REQ-1250, kit 0.45). A twelfth prize game: guess how many cookies
-- are in the jar. The prize is still drawn by the database; the jar is for show. The play row may name it and the
-- game_kinds setting gains it (an Admin removes it there to turn it off).
-- Backward compatible: the old image ignores a game name it has no file for.
alter table app.game_play drop constraint game_play_game_check;
alter table app.game_play add constraint game_play_game_check check (game in ('wheel', 'scratch', 'blackjack', 'cups', 'plinko', 'pack', 'coin', 'dice', 'slots', 'drop', 'mystery', 'jar'));
update app.setting set value = value || '"jar"'::jsonb, label = replace(label, 'mystery)', 'mystery, jar)') where key = 'game_kinds' and jsonb_typeof(value) = 'array' and not (value ? 'jar');

update app.schema_marker set version = 92, applied_at = now();
