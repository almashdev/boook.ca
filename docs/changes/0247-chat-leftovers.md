# Change record: a chat keeps no old To do (0247, REQ-135, 2026-12-26)

The live site showed somebody waiting in the chat since the day before. It was our own test: the agent's answer was refused (fixed in 0194, and since 0229 a refused answer is written again or a person is named), and nobody closed the test.

- A chat an agent left to a person stays open until that To do is done (at most 14 days), when we can reach the person. It used to close by itself after a day.
- The waits of our own tests end (0245 closes the tests). A To do of a chat that has its answer ends.

Test: `db/tests/99_waiting.sql`.
