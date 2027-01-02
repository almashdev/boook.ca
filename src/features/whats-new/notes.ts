import type { ReleaseNote } from '@almash/kit/whatsnew';

// What staff see once after a release (newest by date). Add a note when a release changes what staff do; the release name is unique.
export const STAFF_NOTES: ReleaseNote[] = [
  { release: 'p2027-01-02-five-agents', date: '2027-01-02', summary: 'Five agents with a name, and one list of what we tell customers.',
    items: [
      'Felix helps visitors and leads, Olivia helps guests with a stay, Gordon does Operations, Crew and the Admin desk, Victoria does Finance. The names are for us only.',
      'Skye is new: she drafts posts for social media and words for a page, and looks at where leads come from. A person approves everything. She is off until an Admin turns her on.',
      'Admins: Agents has What we tell customers. Add an answer once and every agent uses it, and the website too when you tick the box.',
      'Admins: when an agent needs a decision, write it under Decide, and let the agent answer. It tells the guest in its own words.',
      'After a phone call, the agent does the next steps you agreed, unless you write to the person within two hours.'
    ] },
  { release: 'p2027-01-02-guest-signature', date: '2027-01-02', summary: 'Guests see the signature they drew.',
    items: [
      'A guest who asks for the signed agreement finds it on the stay page under Your signed agreement, with the signature they drew under the text. The PDF they download has it too.',
      'Only the guest of that stay sees the drawing. You still see who signed and when on the stay.',
      'On a request with no offer yet, the card to change the dates is called Dates.'
    ] },
  { release: 'p2027-01-02-chased', date: '2027-01-02', summary: 'Who did not sign is reminded by itself, and check-in details wait for an address.',
    items: [
      'Sales, Guest support and Operations: a person who did not sign a document or a management agreement gets a reminder after 3 and 6 days. Then a To do says who to call.',
      'Admins: check-in details wait until the property has an address. A To do asks you for it, and the details go out once you save it.'
    ] },
  { release: 'p2027-01-02-my-tips', date: '2027-01-02', summary: 'Your tips show on My pay at once, and the next lead is the hottest.',
    items: [
      'When a guest leaves a tip, your share is on My pay right away, with its stay and if it is paid. Before, it showed only after a pay run.',
      'Sales and Guest support: Take the next available lead gives you the hottest lead, not the oldest.',
      'A To do for a waiting chat shows the last three messages. Work an agent hands back opens the lead, the request or the chat itself.'
    ] },
  { release: 'p2027-01-02-new-today', date: '2027-01-02', summary: 'A new Today screen, and lists that are easier to press.',
    items: [
      'Admins, Sales, Guest support, Operations and Finance: Today opens with what waits for you, your main buttons and one tile for each queue. A red tile waits for a person.',
      'On a phone, press anywhere on a row of a list to open it.',
      'Guests and owners pick dates in a calendar that is easy to press.'
    ] },
  { release: 'p2027-01-02-money', date: '2027-01-02', summary: 'A long stay paid in parts, invoices to anyone, gift cards and receipts.',
    items: [
      'Finance, Sales and Guest support: on a stay of 28 nights or more, open Let the guest pay in parts. The first part confirms the stay.',
      'Finance: Invoices, in the Money group, sends an invoice to any person or company and keeps what came in.',
      'Finance: a gift card sold on the site waits on Invoices. It works when you record its money. Gift cards are off until an Admin turns them on.',
      'Operations and Finance: add a photo or a PDF of the receipt to an expense, on the site and in the app (photos).',
      'Finance: a monthly expense gives you a To do on its day. Press Record it or Skip this month.',
      'Admins: reminders for parts and for late invoices are off. Payments and Invoices say who would get one; turn them on in Settings.'
    ] },
  { release: 'p2027-01-02-accounts', date: '2027-01-02', summary: 'See an account as its owner sees it, and join two records of one person.',
    items: [
      'Admins: open Accounts and press View as this person. You see what they see and can change nothing. It ends by itself after 15 minutes.',
      'Admins: on the same page you see the portal as Sales, Guest support, Operations, Finance or Crew.',
      'Admins: join two records of one guest. Everything moves into the one you keep, and the person gets an email.',
      'Admins: change the agreement a guest signs on Agreement wording. Signed ones keep their words.',
      'A guest can change their own sign-in email. Both addresses have to agree.',
      'A night, a day or a lead nobody has taken is now called available everywhere.'
    ] },
  { release: 'p2027-01-02-inbox', date: '2027-01-02', summary: 'One inbox: the chats, emails and requests of a person in one conversation.',
    items: [
      'Sales, Guest support, Operations and Admins: open Inbox. Who waits for an answer comes first, and the number is in the menu.',
      'Read what somebody wrote in the chat, by email and in a request in one place, and answer there. It goes out the way they wrote.',
      'When a request may be from a guest we know, press Yes, link or Not them.',
      'The page of a stay and of an owner shows the whole conversation with the stays, updates and visits.',
      'Guest support and Admins: Leads has Set aside, with the emails nobody has to answer and why. Press This is a customer when one is. Only an Admin sees sign-in codes and bank emails.',
      'Above the answer box it says when somebody left no email or their address does not work, so you know they read the answer only in the chat.',
      'Admins: a To do names the staff pages that opened slowly the day before.'
    ] },
  { release: 'p2027-01-01-more-nights', date: '2027-01-01', summary: 'More nights say yes by themselves, and an offer has a preview.',
    items: [
      'A guest who asks for more nights gets a yes and the price at once when the nights are available and nothing is left to pay. You get an alert. Not paid within 24 hours, they come off by themselves. The rest still waits for you. An Admin can turn it off in Settings, under Stays and guests.',
      'Sales and Guest support: press Preview on an offer to read the exact email before you send it. In the app too.',
      'When an outside calendar fails three times in a row, new instant bookings of that place wait as requests until it reads again.',
      'Finance: a late check-out fee is one To do, not two. The guest reads that nothing is taken yet.',
      'Offers, receipts and stay emails say the check-in and check-out times beside the dates.',
      'A signed-in guest shows in the chat under their own name.',
      'Guests and owners get an email when a new device signs in, and can sign out their other devices.'
    ] },
  { release: 'p2027-01-01-alerts', date: '2027-01-01', summary: 'Every alert opens what it is about.',
    items: [
      'Press an alert, a To do or a phone notice and its own stay, message or page opens.',
      'Dates and times read as people say them, such as January 2, 2:05 pm.',
      'Calendar: a property says when an outside calendar stopped updating, so you check before you book those nights.'
    ] },
  { release: 'p2027-01-01-emails', date: '2027-01-01', summary: 'Guests, owners and leads hear from us at the right moment.',
    items: [
      'A guest hears when an offer ends or is taken back, when the ID is approved, and how a payment came in.',
      'Sales and Guest support: email a guest from the stay, send the link to pay, make a stay request from a lead, and ask people under Went quiet if they still need help.',
      'An alert comes again while nobody took a request or a lead. A hot lead, and one who is back on the site, raise an alert.',
      'Finance: tell a guest that an e-Transfer did not work, and put a payment right that was recorded on the wrong stay.',
      'Admins: plan a management fee for a later day. Owners get an email, and the fee starts by itself.',
      'An email that does not arrive becomes a To do to call the person.'
    ] },
  { release: 'p2027-01-01-etransfers', date: '2027-01-01', summary: 'e-Transfers find their stay.',
    items: [
      'Finance and Admins: Payments has a list of e-Transfers that wait, each with the stay it is most likely for. Record it with one press. The guest gets the receipt.',
      'You get a To do only for an e-Transfer that the site cannot place.',
      'Owners: the switch to record proven ones by itself is on the same page. It is off.'
    ] },
  { release: 'p2027-01-01-pick-a-kind', date: '2027-01-01', summary: 'Guests can pick a kind, and the site picks the place.',
    items: [
      'A guest picks a kind, such as a cottage or a car with a driver, a place and days. The site picks the lowest price that fits and opens it with the days filled in.',
      'Local businesses, Latest requests shows Our pick for the kind. If that one cannot do it, offer the same kind at a similar price.',
      'Sales gets a To do when a kind has nothing to book near Toronto.'
    ] },
  { release: 'p2027-01-01-app-chat', date: '2027-01-01', summary: 'Visitors can chat with us in the phone app too.',
    items: [
      'A chat from the app shows in your Inbox like one from the website. You answer it the same way, and the person reads the answer in the app.',
      'A person who leaves an email in the chat writes it as a message, so you see it too.'
    ] },
  { release: 'p2026-12-26-caller-address', date: '2026-12-26', summary: 'Add the email address of a caller to their lead.',
    items: [
      'Sales and Guest support: a lead who called and left no email address has a field for it now, on the website and in the app. Ask for it, type it and press Save email address.'
    ] },
  { release: 'p2026-12-27-greetings-on', date: '2026-12-27', summary: 'Holiday greetings are on, with a small code and points.',
    items: [
      'Guests who agreed to our emails get one greeting on the day of each holiday. The code goes in the Prize or rewards code box of an offer.',
      'Admins: stop or change them under Rewards, Holiday greetings.',
      'Nothing goes out while our mailing address in Settings is empty.'
    ] },
  { release: 'p2026-12-27-emails', date: '2026-12-27', summary: 'Emails to our addresses show up as leads and get an answer.',
    items: [
      'An email a guest sends to hello, support, billing or privacy is a new lead that says it came by email. It gets the first answer by itself, like a form. You take over what needs a person.',
      'The note on the lead says which number of theirs they name. If the number is not theirs, tell them nothing about it.',
      'A new lead gets its first answer in one to two minutes.'
    ] },
  { release: 'p2026-12-26-today', date: '2026-12-26', summary: 'Today shows the To dos of your own role.',
    items: [
      'Today lists what your role has to do. Tasks, Everyone still lists the whole team. An Admin sees everything on Today.',
      'A To do that closes by itself says when, and has no Done button.',
      'Extra nights a guest accepted, did not pay and did not stay for come off when they leave. Nights they stayed for are still owed.'
    ] },
  { release: 'p2026-12-26-waiting', date: '2026-12-26', summary: 'Nobody waits without an end.',
    items: [
      'A chat that nobody answers is told to the team again every hour of the day, and the person gets one message that we still have it. Its To do closes with your answer.',
      'Leads and stays: Only a person writes to them stops automatic follow-ups, marketing and agents for that person.',
      'A photo ID you approved counts for the next stays of the same guest for one year.',
      'A call on the shared line opens the person who booked last with that number.',
      'Admins: Site health shows when each job last did something, and you hear the first time the mail service refuses an email.'
    ] },
  { release: 'p2026-12-26-requests', date: '2026-12-26', summary: 'Guests ask for a business\'s dates on this site only, and the business never gets who asked.',
    items: [
      'No page, email or app screen gives a guest a business\'s website or phone, or a business a guest\'s name, email or phone, also after a yes.',
      'Sales: when a business says yes, a To do asks you to send the guest the price and how to pay.',
      'Sales: a long look by someone we can reach is a new lead.'
    ] },
  { release: 'p2026-12-26-find-choice', date: '2026-12-26', summary: 'Type to find a choice in every long drop-down list.',
    items: [
      'Open a list with more than a few choices and type part of the name. It works on the website and in the app, on a phone and on a computer.'
    ] },
  { release: 'p2026-12-26-price', date: '2026-12-26', summary: 'The 30% limit counts every way to make the nights cheaper.',
    items: [
      'A lower price on a line, several small discounts, and a discount on extra nights count together. More than 30% of the usual price of the nights needs an Admin.',
      'A charge you added can always come off again, and a higher price needs nobody.'
    ] },
  { release: 'p2026-12-26-phone', date: '2026-12-26', summary: 'Easier to work with on a phone.',
    items: [
      'The page stays where you are when you tick a job or send a form.',
      'A discount of more than 30% of the nights needs an Admin. More than the nights is refused for everyone.',
      'A stay with an open problem shows the problem first.',
      'Guest has checked in shows from the day before the check-in.',
      'Confirm the dates is a plain button now, because it skips the payment. Send the offer is the usual way.'
    ] },
  { release: 'p2026-12-26-suppliers', date: '2026-12-26', summary: 'Compare suppliers, a first choice for turnovers, and owners who are reminded.',
    items: [
      'Operations: Supplier prices puts the prices of suppliers side by side. Open it from a job in Maintenance or an item in Supplies. A PDF or an email fills in the form; you confirm the price.',
      'Operations: the Crew plan shows the first choice. A new turnover that nobody was chosen for goes to that person after 15 minutes, with one email. An Admin picks who it is.',
      'Sales: an owner is reminded of a waiting step after 2, 5 and 10 days, with the reason. Your To do to call opens after the last one, and closes when the step is done.',
      'Property owners: Overview starts with the money: earned this month, on its way, and paid this year.'
    ] },
  { release: 'p2026-12-26-follow-up', date: '2026-12-26', summary: 'See and undo what an agent changed.',
    items: [
      'Admins: Agents lists each change an agent made, with what it was before and Undo.',
      'The Sales and Guest support agents can look up a code that a guest typed and say whether it works today.'
    ] },
  { release: 'p2026-12-26-lists', date: '2026-12-26', summary: 'Find, filter and sort every list.',
    items: [
      'A list with 8 rows or more has a box to find a row, filters such as Status, and the order. The site remembers your order on every device.',
      'A long list opens with 50 rows. Press the line at the foot for the rest.',
      'The line under each page title is shorter. The details are in the staff guide.',
      'What\'s new no longer opens over an offer, a payment or a check-in.'
    ] },
  { release: 'p2026-12-26-app-offline-voice', date: '2026-12-26', summary: 'Speak instead of typing in the app, and stays open with no signal.',
    items: [
      'Everyone, in the app from its next update: under each long box, Speak instead of typing turns your words into text. Check them before you send.',
      'Guests: a stay or a place they opened before opens with no signal, for up to 7 days. The address and how to get in are not kept on the phone: they are in the email, when the guest\'s steps are done.',
      'Guests: Directions beside the address opens the maps of the phone.',
      'Property owners: a property they opened before opens with no signal. Money and stays ahead need a signal.'
    ] },
  { release: 'p2026-12-26-sign-docs', date: '2026-12-26', summary: 'Send any PDF to be signed, and get it back with its certificate.',
    items: [
      'Everyone: open Documents to sign, add a PDF and up to 10 people. Type a name to find a guest, a property owner or a partner. The page finds the places to fill in and to sign.',
      'Each person gets an email with a private link and signs on a phone or a computer. Send a reminder from its page, once a day at most. When all have signed, everyone gets the signed PDF with its certificate.',
      'Write what your desk does next: it becomes a To do once the last person has signed.',
      'The agreement of a stay is still signed with its offer.'
    ] },
  { release: 'p2026-12-26-more-invitations', date: '2026-12-26', summary: 'Invitations to local businesses grow to 200 a day. They are off for now.',
    items: [
      'Sales and Admins: when invitations start, 25 go out on the first day, then 50, 100 and 200 a day. They leave between 9 a.m. and 5 p.m.',
      'Admins: they stop by themselves when more than 3 in 100 bounce or more than 1 in 1,000 are marked as spam. You get an alert, and switch them on again in settings.'
    ] },
  { release: 'p2026-12-26-slow-invitations', date: '2026-12-26', summary: 'Invitations to local businesses will start slowly. They are off for now.',
    items: [
      'Sales and Admins: when invitations are switched on, 10 go out a day. An Admin who raises the limit lets them grow by 10 a week.',
      'Admins: none goes out before Amazon tells this site about bounces and complaints. The first complaint stops them all.',
      'Guests and owners, in the app: the widget shows the whole line, for example Check-in 4 p.m.'
    ] },
  { release: 'p2026-12-25-live-map', date: '2026-12-25', summary: 'The live map keeps up by itself, and a bug report takes your own pictures.',
    items: [
      'Sales, Guest support and Admins: a person who comes to the site or leaves it shows on the live map within a few seconds, on the website and in the app.',
      'Everyone: Report a bug takes up to six pictures at once and sends them while you carry on. The app has the same form.',
      'Everyone, in the app from its next update: a bar at the top of every screen with your alerts, search and a menu. The name of the page stays in sight while you scroll, and each list has its search under its name.'
    ] },
  { release: 'p2026-12-25-still-to-pay', date: '2026-12-25', summary: 'Change a price without a new offer, and guests see all they owe.',
    items: [
      'Guest support, Sales and Admins: on a stay, Change the price or the dates changes one line, adds a charge or a discount, or moves the dates of an open offer. The guest gets the next version and the other lines keep their price. No need to withdraw first.',
      'Guest support and Admins: the same on a signed stay. Dearer leaves a balance with a Pay button on the guest\'s page.',
      'Finance: when a paid stay gets cheaper, one To do holds the difference and the amount is filled in under Refund. Nothing goes back by itself.',
      'Finance: a stay that has checked out no longer closes by itself while money is open on it. If the guest paid another way, record it on the stay.',
      'Admins: a refund that waits for you never grows, and the Admin who lowered the price cannot approve it.',
      'Take the tick off Tell the guest by email to save quietly. The history says Not emailed, and one press sends it later.',
      'Guests see everything they owe under Still to pay, and can pay a damage claim there by card. A paid claim closes by itself.'
    ] },
  { release: 'p2026-12-25-holiday-greetings', date: '2026-12-25', summary: 'Holiday greetings for guests are ready, with a small code and points.',
    items: [
      'Guests who agreed to our emails can get one email on each holiday, with a code for 5% off the nights (at most $50) and 100 points.',
      'A holiday code goes in the Prize or rewards code box when you send an offer. It works once a person and never with another discount.',
      'Admins: Rewards, Holiday greetings has every holiday, its words, its next day and the gift.',
      'Admins: the greetings are off for now. They start when a STOP sent by text reaches this site too, and our mailing address is in Settings, Partners and links.'
    ] },
  { release: 'p2026-12-25-ready', date: '2026-12-25', summary: 'Every stay says Good to go or Not yet, and a deposit waits when somebody wrote about damage.',
    items: [
      'Guest support, Operations and Admins: a stay shows Good to go, or Not yet with what is missing, before check-in. If the guest goes in anyway, write why.',
      'Guest support and Operations: when you ask for an ID again, pick what is wrong. The guest reads the exact fix, and the To do opens again when the new photo is in.',
      'Finance, Operations and Admins: a deposit hold waits for a claim, damage found, words about damage or money owed. Read the words on the stay and press Not damage to charge with the reason. Only an Admin can release it anyway.',
      'Guest support: a guest whose card refused the hold can use another card on their stay page. You get an alert when a stay starts within a day and is not ready, and when a guest is there and nobody has answered.',
      'Operations and crew: a check-in, a check-out or a turnover that nobody recorded comes back as a reminder once a day.'
    ] },
  { release: 'p2026-12-25-id-photos', date: '2026-12-25', summary: 'An ID photo nobody can read is asked for again at once.',
    items: [
      'The site looks at each ID photo as it arrives. One that is too dark, blurred or small is asked for again at once, and the guest reads why.',
      'It asks once a day for each side. The next photo comes to you as it is, so nobody is stuck.',
      'Nothing is approved or refused by the site: a person still decides on Guest ID.'
    ] },
  { release: 'p2026-12-25-todos', date: '2026-12-25', summary: 'One To do for each person, and To dos that close by themselves.',
    items: [
      'Two reasons to contact the same person now make one To do. The other reason shows after "Also:". Do them all in one contact.',
      'Work an agent handed back closes by itself once somebody answered the person.',
      'A To do goes to the role that can do it. An Admin only gets what no other role may do.',
      'You get an alert when an Admin says yes or no to a refund you asked for.',
      'Admins: a bug report opens again if the fault comes back after the fix.'
    ] },
  { release: 'p2026-12-25-photos', date: '2026-12-25', summary: 'Pick many photos at once and carry on while they are sent.',
    items: [
      'Crew, Operations and Guest support: on a turnover or a check-in visit, Choose photos opens your camera roll and takes as many as you pick. Press the last button and go to the next job: it is saved when the last photo is in.',
      'A line at the bottom of the screen says how many photos are on their way. If one needs you, it says so there.',
      'Operations and Admins: photos of a property keep the order you picked them in.',
      'Finance: evidence for a charge takes several photos or PDFs at once.',
      'Guests and owners: the same for their ID, a problem, photos on arrival and their own listing. In the app this needs the next app update.'
    ] },
  { release: 'p2026-12-25-seen', date: '2026-12-25', summary: 'A number goes away once the thing is opened.',
    items: [
      'Everyone: open an alert, or the page it is about, and it stops counting on your phone and on your computer.',
      'Guest support, Sales and Admins: a chat a colleague has opened no longer counts for you. It stays waiting until somebody answers, and counts again when the guest writes again.',
      'The Alerts page lists every unread alert first, however old. A To do counts until it is done, as before.'
    ] },
  { release: 'p2026-12-25-statements', date: '2026-12-25', summary: 'Your pay statements are PDFs in My pay.',
    items: [
      'Everyone: My pay has a PDF for each approved pay statement, and shows your tips on it.',
      'Everyone: the email about pay sent lists each part of the pay and the total.',
      'Finance: when a guest pays a second tip on the same stay, you get a To do to refund it at the card processor.'
    ] },
  { release: 'p2026-12-25k', date: '2026-12-25', summary: 'Businesses claim their page by themselves, with a link to the email on their website.',
    items: [
      'Sales, Operations, Guest support and Admins: every business page without an owner shows Claim this business, on the website and in the app.',
      'The business checks its details and signs the terms. Requests that were waiting are in its account at once.',
      'Local businesses, part Claims, shows each claim and the proof. Needs a check means: call the number on the website of the business, never one the person gives you. If the claim says that the website changed, take the number from another source.',
      'Only an Admin can undo a claim. The page is unclaimed again and what the wrong person entered is removed.'
    ] },
  { release: 'p2026-12-25j', date: '2026-12-25', summary: 'A yes to a guest now has an end, and refunds count together for one stay.',
    items: [
      'Guest support and Operations: when you approve more nights or another time, the guest has 48 hours to accept. After that it closes and the guest is told.',
      'Finance: the refund limit is for all refunds of one stay together. A stay that grows past 27 nights gives you a To do about the short-stay tax charged before.',
      'Admins: To dos about the site itself, such as a crash or a bug report, show to Admins only.',
      'Admins, Sales and Guest support: Visitors in the app has the live street map.',
      'Everyone: a button your role may not use is no longer shown. Turnovers are started and finished by the crew and Operations.',
      'Guests can play the prize games in the app. Someone who books with an address we know under another name gets the links by email, not on the screen.'
    ] },
  { release: 'p2026-12-25-pay', date: '2026-12-25', summary: 'A guest who comes back to the card page later can pay.',
    items: [
      'Guest support, Finance and Admins: a guest can open their card page again at any time and pay. Send them back to their offer when they ask how.',
      'The page says that a payment is done only when the money is in. While the bank is still working on it, the page says so and asks the guest not to pay again.',
      'A stay that is cancelled, changed or paid another way takes no money from an old card page.',
      'When the card form does not load for a guest, Finance gets one To do and Admins get an email. Offer the guest e-Transfer.'
    ] },
  { release: 'p2026-12-25i', date: '2026-12-25', summary: 'A local business with no picture of its own shows an example, marked as one.',
    items: [
      'Sales, Guest support, Operations and Admins: on the list, in Local businesses and in the app, a picture marked Example picture is not of that business. Say so when a caller asks. It goes away when the business adds a photo or its website has one.',
      'Photos of the business itself always come first.'
    ] },
  { release: 'p2026-12-25h', date: '2026-12-25', summary: 'The phone widget shows the photo of the place, and the app reads better in small spots.',
    items: [
      'Crew: the widget shows the photo of the place of your next turnover. Guests and property owners see the photo of their place too.',
      'Guest support, Sales and Admins: a chat in the app says which answers were automatic.',
      'Admins: Logs in the app use the same words as on the website.',
      'Everyone: local businesses on the home page of the app are cards with their photo, name and price. With very large text, the request form and the lists of provinces keep to the screen.'
    ] },
  { release: 'p2026-12-25g', date: '2026-12-25', summary: 'The BOOOK app shows your day on the Home Screen and the Lock Screen.',
    items: [
      'Admins, Sales, Guest support, Operations and Finance: the new widget counts what waits in My day. It shows counts only, never a name or an amount.',
      'Crew: the widget shows your next turnover and when it must be ready. On an iPhone, a card with a timer runs on the Lock Screen from the start of a turnover until you finish it.',
      'Guests see their next stay and what it still needs, and a card on the check-in and check-out days. Property owners see the next arrival or departure at their places.',
      'Hold the app icon to open the main pages of your role. This needs version 1.1.0 of the app.'
    ] },
  { release: 'p2026-12-25f', date: '2026-12-25', summary: 'A form that was started and not sent is now a lead, and so is a phone number left to see the photos.',
    items: [
      'Admins, Sales and Guest support: when a person types an email or a phone number into a form and stops, Leads shows them after a few minutes with what they typed and the page they were on.',
      'After the first photos of a place the visitor is asked once for a mobile number. They can skip it. A number they leave is a lead.',
      'Press Take the next available lead, or take one from its page. Give it back if you cannot work on it.',
      'What happened on the lead page saves the call, text or email, what came of it and when to try again. You are reminded at that time.',
      'A person who did not finish gets one email in all. Nobody who unsubscribed gets it. The BOOOK app works the same way.'
    ] },
  { release: 'p2026-12-25e', date: '2026-12-25', summary: 'One list for everything people can book, with filters, and a shorter menu.',
    items: [
      'Sales and Guest support: Book on the website and in the app is one list of cars, boats, jet skis, small stays and chauffeurs. A visitor filters it by kind, place, dates, type of place, bedrooms, people, price and what it has.',
      'A fact a business has not given is never guessed. The list says how many have not told us, and a visitor can show those too.',
      'You can send a visitor the address of the page with the filters set: it opens the same list.',
      'Everyone: the menu has at most 7 groups of 7 links. Pages that belong together share one link and a row of buttons on top. My day is under You.'
    ] },
  { release: 'p2026-12-25d', date: '2026-12-25', summary: 'Every listing page shows the price, a calendar, who you rent from and how booking works.',
    items: [
      'Sales and Guest support: the page of a local business has large photos, the price with where we saw it, a month calendar, who they are and how they answer. When we do not know something, the page says so.',
      'Our own listings say who the visitor rents from and how booking works. On a phone, a bar at the foot goes to the dates.',
      'A person who posts a listing reads how complete the page is and what to add: photos, price, times, house rules, a few words about them. Tell them so when they call.',
      'A request is refused with the reason when it is shorter than the shortest stay, has too many people or falls on a closed day. The BOOOK app has all of it.'
    ] },
  { release: 'p2026-12-25c', date: '2026-12-25', summary: 'Local businesses, posted listings, requests and invitations, a photo editor and a lead dashboard.',
    items: [
      'Visitors find small stays, boats, jet skis and chauffeurs from other businesses across Canada and ask for dates. One business is asked at a time; with no answer in 24 hours the next nearest is asked.',
      'Admins, Sales and Operations: Local businesses holds the listings people post. Publish them or ask for a change. Guest support can read the page.',
      'Anyone can post a listing for free. A car goes to our car rental partner by itself when that connection is set up; if not, Sales gets a To do.',
      'A request to a business we cannot reach tells the visitor so, and Sales gets a To do. Invitations to claim a page start once our mailing address is in Settings: 25 a day, building up to the limit.',
      'Operations and Admins: Edit under a property photo turns, brightens or crops it, and Undo edit brings it back. Owners have the same.',
      'Admins, Sales and Finance: Leads has a Dashboard with where people come from and what became of them.',
      'The guides and the academy have new pages and lessons for all of this.'
    ] },
  { release: 'p2026-12-25b', date: '2026-12-25', summary: 'A shorter menu, a search box, your own list for the day, and guests who change their stay themselves.',
    items: [
      'Everyone: the menu has up to 7 groups. On a phone your four main pages sit in a bar at the bottom. The search box finds a stay, guest, place, owner or lead.',
      'Everyone: My day lists what waits for you, also once by email each morning. A soft sound says when new work arrives; the sound button turns it off.',
      'Sales: Leads shows who to call first, with the reasons.',
      'Guest support: a guest can ask for more nights or another time. Approve or decline it on the stay page. A stay with no deposit hold or an open balance becomes a To do.',
      'Operations: Crew plan shows who has which turnover and how long it takes. Supplies says what to reorder. You can write a place\'s house guide.',
      'Crew: Crew plan and Supplies are in your menu.',
      'Finance: Search and files finds stays, payments and guests and saves the list as a file.',
      'Admin: settings are grouped by topic, with a find box and amounts in dollars. Pricing rules are ready and start switched off.',
      'Guests can save places, compare them and ask to hear when dates open. Owners see a month calendar, their performance and a year summary. The BOOOK app has all of it.'
    ] },
  { release: 'p2026-12-25', date: '2026-12-25', summary: 'Every staff role has an agent for its desk work.',
    items: [
      'Agents is a new page in the menu. Ask the agent of your role for something, and read what it did. Each agent is off until an Admin switches it on.',
      'An agent answers people who wait over 10 minutes, takes To dos nobody took and does a daily round. What needs a decision comes back to you as a To do.',
      'An agent never moves money, checks an ID, cancels a stay or gives a discount.',
      'Crew: Check-ins and My pay open again.'
    ] },
  { release: 'p2026-12-24', date: '2026-12-24', summary: 'Visitors has a live map.',
    items: [
      'Sales, Guest support and Admins: open Visitors to see who is on the site now on a street map, with the leads and stays of the last 7 days.',
      'Tap a pin for the town, the page and how the person found us. The map and the list under it update by themselves.'
    ] },
  { release: 'p2026-12-19', date: '2026-12-19', summary: 'Guests see a tip for the weekly stay price.',
    items: [
      'While a guest prices a stay of 4 to 6 nights, a tip says how many more nights reach the weekly stay price, with an Add nights button.',
      'A form that takes an email warns when it is an Apple Hide My Email address, which may not get our messages.'
    ] },
  { release: 'p2026-12-07', date: '2026-12-07', summary: 'The staff portal now has a What\'s new note.',
    items: [
      'What\'s new is in the menu bar: open it any time to read the latest changes.',
      'Report a bug is next to it: describe what happened and a screenshot goes with the report.',
      'The prize game and the chat sit in their own corners and no longer cover each other.',
      'Payouts to host and owner banks run through Airwallex once an Admin approves them.'
    ] }
];
