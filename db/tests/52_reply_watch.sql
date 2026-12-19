-- REQ-108: a guest's chat message with no staff reply in 10 minutes opens one To do; a staff reply closes it.
select test.suite('reply watch');
insert into app.chat_thread (id, visitor_key, status) values ('00000000-0000-4000-8000-00000000c108', repeat('a', 64), 'waiting');
insert into app.chat_message (thread_id, author, body, created_at) values ('00000000-0000-4000-8000-00000000c108', 'guest', 'Is the loft free on Friday?', now() - interval '15 minutes');
select test.eq('the late chat message opens a To do', app.reply_watch(), 1);
select test.eq('it opens only one', app.reply_watch(), 0);
insert into app.chat_message (thread_id, author, body) values ('00000000-0000-4000-8000-00000000c108', 'staff', 'Yes, it is.');
select test.eq('a staff reply closes it', (select replied_by from app.reply_event where ref = '00000000-0000-4000-8000-00000000c108'), 'person');
select test.eq('the matrix shows the chat row', (select x ->> 'label' from jsonb_array_elements(app.reply_channel_matrix()) x where x ->> 'channel' = 'chat'), 'Live chat');
