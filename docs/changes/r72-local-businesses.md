# Change record: local businesses (REQ-119, 2026-12-24)

| Migration | What | Source |
|---|---|---|
| 0120 supply | Tables `supply_business`, `supply_link`, `supply_item`, `supply_photo`, `supply_file_gone`, `supply_request`, `supply_ask`, `supply_hold`; their functions; the staff desk `/staff/supply`; settings `supply_*`; `samples_visible` off | new: no reference row covers it. The reader of the open map data and of a business's own site is the kit's `supply` module |
| 0121 learn content | guest and staff guide sections | `npm run learn:migration` |
| 0122 cars out | sends a posted car to the partner and keeps its answer | new: no reference row covers it |
| 0123 find nearest | lists show the best filled in and the nearest first | new |

What a person can do: find small stays, boats, jet skis and chauffeurs across Canada at `/find`, ask for dates, and get one answer. A business claims or removes its page by a link sent only to an address on its own web domain or the one it publishes. Anyone posts a listing for free at `/post-a-listing`; staff publish it. A posted car is never public here: its owner agrees that it goes to the car partner for approval.

Rules that hold in the database:
- One home a listing: price, calendar and requests are only here. The sister site shows it from `/api/public/supply` and sends the visitor to this site. One accepted request closes the days (an exclusion constraint), so nothing is booked twice.
- One business is asked at a time. No answer in `supply_answer_hours`, or a no: the next nearest one is asked, up to `supply_ask_max`. The visitor's name, email and phone are shown only to the business that said yes.
- Public reads never carry an address, phone or email. An unclaimed page says that it is made from public facts.
- Emails to businesses with no account are off (`supply_invites_on`) and need our mailing address (`supply_mail_address`), their own sender (the setting `supply_mail_from`) and `LINK_SIGNING_KEY`. Only a published address with no note against it, with one-click unsubscribe, a daily cap, and a stop by itself after bounces or one complaint. Until then a request to an unclaimed business makes a Sales To do.
- What staff hide (`blocked`) or a business takes off (`removed`) stays off through every import.
- A live listing's owner may change it without a new review; a listing that staff sent back returns to review when it is saved.

Phone app: every page above has its own screen (`FlowsListing`, drawn from `/api/m/v1/listings/*`; the staff desk in `StaffScreen`), so a business can claim its page, add photos, block days and answer requests in the app.

A car people post goes to the car partner by itself (0122 cars out: `partner_state`, `partner_tries`, `partner_next`; job `supply-cars` every 5 minutes; key `CARS_PARTNER_KEY`). The owner reads how far it is. With no key, or when the partner refuses it, the Sales To do stays open.

The import itself is a server job of the hub repo: it prints counts only.

Cars and Ajar listings refresh by themselves (REQ-121): the CarmaCars list is read live, at most 30 seconds old here; job `fleet-watch` (every 5 minutes) fails when the feed is empty or the pages differ from it, and `supply-ajar` (every 30 minutes) fails when Ajar's feed does not answer or a tenth of it cannot be shown. Three failures in a row raise the site health alert.

## 0129: honest requests (REQ-119)

- A page knows whether a request reaches the business by itself: it has an account, or we may email it. If not, the page says so, its own website (or its public phone when it has no website) comes first, and the form asks our team to contact them.
- The visitor's email says the same (`supply_request_by_team`). Sales gets a To do for each such request, as before.
- The "no answer" email no longer says that we asked businesses we could not reach.

## 0130: invitations build up (REQ-119)

- The owner said yes on Dec 25 to at most 200 a day. The job starts at 25 a day and doubles every 5 days up to that. They leave from `hello@listings.boook.ca`; an answer comes to our desk.
- Nothing goes out until `supply_mail_address` holds our mailing address. More than 3 in 100 bounces or one spam complaint switches them off and tells the Admins.

## Migration 0131: deleting the files of dropped photos (REQ-119)

- The job supply-photos failed on every run, because the function took a text array and the site sends JSON. No listing or photo in use was touched; dropped files stayed longer than they should.
- The invitations job now fails with a clear message when invitations are on and `LINK_SIGNING_KEY` is missing. Before, it stopped without a word.

## Migration 0132: facts, and businesses that only their own website can prove (REQ-119)

- `facts` on a business: check-in, check-out, shortest stay, season, size, largest group, since when, family run. They come from the business's own website as numbers or a yes. Page, card, phone app and the feed to Ajar carry them; the words are `factLines` of the kit (0.59.0).
- `ask`: the import sends businesses that the map alone cannot prove (marinas, companies filed under another category, low map confidence). They stay hidden until their own website shows that they are open and rent. Then they are listed and stay listed at the next import.
- A web address that is gone, or a site that says it closed, hides the business. A site with no answer twice, two days apart, loses its link and shows its public phone; with no phone it is hidden.
- `supply_reader`: one higher reads every website again once. Three facts or services make a page worth a place in the sitemap.

## Migration 0170: the photos of a business's own website (almash REQ-129, REQ-119)

- `site_photos`, `site_photos_url`, `photos_off` on a business. Only addresses are kept, at most 30, all https: each photo loads from the business's own address. `photo_from` ({name, url}) on a card, a page item and a feed item is the credit; it is null for an upload.
- Order: its own upload, then its website's photos (only on the first kind it rents, until its first upload), then what the page shows without a photo. `supply_site_photos` is the off switch.
- A website that is gone, closed, sold or says no loses them at the next read; one with no answer at the second in a row. Another web address starts empty. The feed sends at most 3.
- "Remove my photos" works at once: in the invitation and claim emails (`/claim/<token>?do=photos`), on the claim page and in the app beside claim and remove, on the business's own listing, and for staff ("Website photos off"). `photos_off` lasts: the reader is told not to look again.
- A new listing of another kind no longer reorders the kinds of a business. `supply_reader` is 3: every website is read once more.
