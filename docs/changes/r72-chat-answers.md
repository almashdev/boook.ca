# 0143: the site chat answers common questions at once

- Price, check-in time, deposit, cancelling, pets, parking and owner questions get an answer straight away, made from the settings and from the place the visitor is looking at (src/features/site/chat-answers.ts). No model, nothing guessed: with no fact on file the question goes to a person.
- A quick answer alerts nobody. Anything else, a problem, or "Talk to a person" reaches the Inbox as before. Once a person has written in a chat, or a question is waiting for one, the quick answers stay out of it.
- Backward compatible: one patched function; the previous image runs on this schema.
- Test: db/tests/60_chat_answers.sql and src/features/site/chat-answers.test.ts. Schema marker 0143.

## For staff
- Chats that show a quick answer need nothing from you. Reply as usual when a visitor asks for a person.
