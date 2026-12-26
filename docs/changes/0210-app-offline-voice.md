# 0210: the phone app with no signal, and voice (REQ-112, 2026-12-26)

- Pages opened before open with no signal, for 7 days, sealed on the phone: public pages, places to book, the guest's own stays, the owner's own properties (`apps/boook-native/src/kept.ts`). A line at the top says when the page was loaded, and it reads again by itself when the site answers. Signing out removes them.
- Kept on purpose: the total of a guest's own stay, and an owner's own property with its address.
- A page shown from the phone is only read: its forms save again when the site answers.
- Never kept: a guest's way to the place (address and access), the house guide, payments and what is still to pay, offers, agreements, links with a key, messages, ID photos, a second contact, and every staff, Admin, investor and partner page.
- `GET` and `POST /api/m/v1/voice`: a signed-in guest or owner (20 a day) or staff member (60 a day) speaks, and the recording becomes words. It goes through our server to Cloudflare's speech service and is not kept. The privacy policy says so.
- Directions beside the address of a stay, only while the check-in details are open.
- A tick when something is saved or sent.
- Migration 0210 holds the guides only. The app part arrives with the next app build: `expo-audio` and the microphone text are new in `app.json`.

## For staff
- In the app, press Speak instead of typing under a long box and say it. Check the words before you send.
- A guest with no signal can open a stay seen before. The address and how to get in are in the email we sent, when their steps were done.
