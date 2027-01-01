# A chat message with two questions gets two answers (platform REQ-142, REQ-145)

Before: a visitor wrote "We are two families with a dog and a baby. Which place would you suggest, and can we get in before noon?" and read only the line about pets. The chat counted as answered, so the website's AI, the agents and the team never saw the rest.

Now (0269, kit 0.121.11):

- The chat looks at each question of a message: the site's own answers first, then the website's AI.
- What is still open stays on the waiting list. The visitor reads the answer we have, then that the rest comes here in the chat.
- A chat that waited stays waiting when the visitor writes again and that second message has a quick answer.

Test: `db/tests/60_chat_answers.sql`, `src/features/site/chat-answers.test.ts`.
