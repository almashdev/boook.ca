# 0179: an example picture where a local business has none (REQ-129)

- A card and a page of a local business with no photo of its own, and none on its website, show an example of its kind: a room, a cottage, a cabin, a hostel, a boat, a charter, a tour boat, kayaks, a marina, a jet ski, a limousine or a car with driver. The picture says "Example picture", and the page says that it is not of that business and who made it.
- The pictures are free ones from Wikimedia Commons (public domain, CC0 or CC BY), looked at one by one, 960 px wide, with number plates blurred. The credits are on the page and on /find.
- An example never counts as a photo: the filter "Has a photo", the order of the list, search data and shared data do not see it.
- The app shows the same, from the same code.

Migration: db/migrations/0179_learn_content.sql publishes the guides. Test: src/lib/examples.test.ts, src/server/mobile/listings-doc.test.ts. Rollback: the older site keeps working on this schema.
