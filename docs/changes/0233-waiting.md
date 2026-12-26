# Change record: nobody waits without an end (0233, REQ-135, 2026-12-26)

The checks that found faults on the reference site were repeated here. What was open:

1. A chat nobody answered raised one alert and one To do, and closed by itself after a day. Now the team is told again every hour from 08:00 to 22:00, the person gets one message after 30 minutes, the chat stays open while they wait, and the To do closes with the answer.
2. A returning guest sent a photo ID for every stay. An approval of the last 365 days now counts, unless a later one was refused.
3. An email about today could go out the next day after retries. It is now dropped when its day is over. Admins hear the first refusal of the mail service, with addresses taken out.
4. A phone alert that can wait rang at night. It now waits for the morning, except when it is urgent, about a booking or money, or an answer to a message.
5. Nothing could stop automatic messages to one person. **Only a person writes to them** does, by email and phone number (`app.person_only`).
6. The shared line opened the oldest record with a number. It now opens the person who booked last.
7. A job reported only that it ran. It now keeps when it last did something and what (`last_did_at`, `last_did`).
8. A drafted social caption opened with a question. It now opens with the words people search for, such as "Short term rentals in Toronto". Staff still approve each post.
9. Two runs at the same moment could both send one email. The reader now takes the emails it reads, for 10 minutes (`claimed_until`).
10. The inbox says where an answer goes: only on the site when the person left no email or the address bounced.

New settings: `chat_again_minutes` 60, `chat_holding_minutes` 30, `guest_id_keep_days` 365, `push_night` 22 to 8.

Also in the code: the page that takes a card is compared each day with the scripts and headers it should have (`src/server/card-watch.ts`).

`0234_learn_content.sql` only publishes the guide.

Tests: `db/tests/99_waiting.sql`.
