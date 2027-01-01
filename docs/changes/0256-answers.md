# 0256 Ten answer pages, and Bing hears of our pages (almash REQ-151, REQ-152)

- **Answers:** `/answers` and ten pages, one for each question people ask ChatGPT, Gemini and Google ("Where can I rent a boat in Toronto?"). The answer comes first, with today's number of businesses and their price range, then the facts and the links. They are in the sitemap, first in `llms.txt`, in the site search, in the app and linked from the FAQ.
- **Bing:** the address list waited for `INDEXNOW_KEY`, which was never filled in on the server, so Bing was never told of a page. The key now comes from the site's address and is served at `/indexnow.txt`.
- The page type and its checks are in the kit (0.117.0), the words in `src/features/answers/list.ts`, the figures in `src/server/answers.ts`. A figure that cannot be read drops its sentence.
- Tests: `src/features/answers/list.test.ts`, smoke run.
- Rollback: the previous image keeps the addresses waiting. Nothing else changes.
