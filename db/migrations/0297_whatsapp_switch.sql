-- 0297_whatsapp_switch: the WhatsApp buttons have their own switch. The shared number was shown as a WhatsApp number before
-- anybody confirmed that it is on WhatsApp, so a person who pressed the button could reach nobody. Off until it is confirmed.
insert into app.setting (key, value, label, is_public) values ('whatsapp_on', 'false', 'WhatsApp buttons on the site and in the app. On only when the shared number is on WhatsApp', true) on conflict (key) do nothing;
update app.setting set label = 'Shared Almash phone line in E.164 form. Set by the hub, never typed here. Empty hides the Call and Text buttons' where key = 'phone_e164';
update app.schema_marker set version = 297, applied_at = now();
