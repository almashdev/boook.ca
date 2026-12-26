# Change record: a chat keeps no old To do (0244, REQ-135, 2026-12-26)

The live site showed somebody waiting in the chat since the day before. It was our own test: the agent's answer was refused (fixed in 0194, and since 0229 a refused answer is written again or a person is named), and nobody closed the test.

- Closing a chat by hand also ends the To do an agent left for it.
- A chat an agent left to a person stays open until that person wrote or closed it. It used to close by itself after a day.
- Our own tests that were still open are closed. A To do of a chat that has its answer ends.

Test: `db/tests/99_waiting.sql`.
