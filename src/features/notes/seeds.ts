// REQ-085: the starting posts of the quiet blog, written by hand. Added to the database by the notes job (kit syncSeedTexts); a post an
// Admin unpublished stays unpublished. Checked by notes.test.ts.
export const NOTE_SEEDS: Record<string, string> = {
  'how-a-stay-request-becomes-a-stay': `---
title: "How a stay request becomes a stay"
description: "What happens between asking for dates on a Boook property and walking in: the offer, the signing, the ID step and when check-in details appear."
topic: request-to-stay
persona: desk
tags: booking
date: 2026-12-06T13:00:00Z
---
Most people who send us a request for a stay want to know one thing first: what happens next? The honest answer is a short chain of steps, each one with a reason, so here it is in order.

## You ask for dates

You choose a property, pick your dates and send a request. That's all. Asking costs nothing and it doesn't hold the place for you, because a request isn't a booking. We're simply telling the property's owner and our own desk that you'd like those nights.

## We send an offer

Our sales desk checks the dates against the property's calendar, which includes the feeds from other listing sites that the owner has connected, and replies with an offer. The offer shows the price and the fees. If the price doesn't suit you, you can just let it lapse.

## You sign, pay and show ID

If the offer works, you sign it online and pay. Signing comes first, so that you've read the house rules and the cancellation terms before any money moves. Once it's done, the dates are yours.

Before the stay, we also ask the guest for ID. It sounds fussy, but it protects the owner, who's lending their home to a stranger, and it protects you too, since it means everyone else in the system has been through the same check.

## The check-in details arrive late, on purpose

You won't get the door details the moment you pay. They appear only inside the check-in window, shortly before you arrive. That's deliberate. Details sent weeks early get forwarded, screenshotted and forgotten, so we keep them back until they're needed.

## Then the stay, and the check-out photos

During your stay, the guest support desk is there if something goes wrong. At the end, you take photos on the way out. Those photos matter later, because they're what we compare against when the deposit is reviewed. If you take them carefully, the review is quick and uneventful.

If any step feels unclear while it's happening, ask. The desk would rather answer a question twice than fix a misunderstanding once.

One last tip: reply to messages from the desk promptly in the days before you arrive. Most stays that go wrong go wrong because a small question sat unanswered, and the answers are almost always quick.
`,
  'what-happens-in-the-hours-between-two-stays': `---
title: "What happens in the hours between two stays"
description: "How a Boook property is turned over between guests, why the calendar matters, and which outside jobs owners tend to forget."
topic: turnover
persona: turnover
tags: property
date: 2026-12-06T13:30:00Z
---
The gap between one guest leaving and the next arriving is where most of the quality of a short-stay property is decided. Guests only see the result, so it's easy to forget how much happens in that gap.

## It starts with the calendar

A turnover can only be planned if the calendar's right. We sync calendars both ways with the listing sites owners also use, so a night booked elsewhere blocks the same night with us, and the other way round. When two calendars disagree, somebody ends up standing outside a locked door, and that's a failure of the schedule, not of the guest.

## The crew does the inside

Crews turn properties over between stays. That means resetting the place to how the next guest should find it, and noticing anything that needs attention, like a bulb that's out or a towel that's seen better days. The point is that a small thing gets fixed before it turns into a bad review.

## The check-out photos come first

Before anyone cleans, the previous guest's check-out photos are reviewed, since they're the record of the property's condition at the moment of leaving. Cleaning first and checking later would erase the evidence.

## What owners forget: the outside

Inside a property gets attention, because guests live there. The outside gets forgotten until it's a problem. Gutters fill with leaves, windows get streaky, and a tired driveway makes the first impression before the door even opens. For that kind of work, owners sometimes bring in a specialist, and for the gutters, windows and pressure washing around Toronto, [CleanGuys](https://cleanguys.ca/) is one option to look at, with single jobs bookable without a contract.

## A rhythm that works

Owners who keep this tidy usually think in two lists: what happens every turnover, and what happens a few times a year. The first list is for the crew. The second is for a calendar reminder.

If you're an owner and any of this sounds like a lot to keep track of, that's the point of handing a property to a team. A routine you can write on one page is a routine somebody can do reliably, week after week, whoever happens to be on shift.

And if you're a guest, the whole thing is invisible when it works. Clean sheets, a working lamp, a calendar that matches reality: nobody writes a review about those, and that's exactly how we like it.
`,
  'what-the-damage-deposit-is-for-and-when-it-goes-back': `---
title: "What the damage deposit is for, and when it goes back"
description: "How the refundable damage deposit on a Boook stay works as a card hold, and what happens to it after you check out and send photos."
topic: deposit
persona: desk
tags: deposit
date: 2026-12-06T13:10:00Z
---
A damage deposit makes some guests nervous, and that's fair. Money that's set aside "just in case" ought to come with a clear explanation, so here's how ours works.

## It's a hold, not a charge

The deposit is a refundable hold on a card, set property by property. Because each property has its own, a studio doesn't carry the same figure as a big family house. The hold isn't spent. It sits there while you stay, and if nothing's wrong, it's released.

## Why it exists

Owners lend us their homes. Almost every stay ends with nothing worse than a few crumbs on the counter, but now and then a chair gets broken or a mattress gets a stain, and the owner shouldn't have to chase a stranger for it. The deposit makes the arrangement fair to the person with the most to lose.

## The part that decides it: check-out photos

When you leave, you take photos of the property. That's the evidence the review works from. Someone on our side looks at them, compares them with how the place was handed over, and if all's well, releases the hold.

So the deposit isn't released the second you walk out the door. It's released after the check-out photos are reviewed. That small delay trips people up. If you've left a good property in good shape, the photos make the review fast. If you skip them, we've got nothing to show, and that's the one situation where the process gets awkward for everybody.

## A few habits that help

- Photograph each room, not just the ones that look nice.
- Take a picture of anything that was already damaged when you arrived, ideally on day one.
- Don't wait for a reminder. The photos belong to the check-out, not the day after.

## If something did get damaged

Tell the desk before the review, not after it. A broken lamp that's mentioned up front is a short conversation. A broken lamp that's found in the photos is a longer one, and it's no more expensive for being honest about it.

The deposit is there so that both sides can relax. Most of the time, it does exactly that and nobody thinks about it again.
`,
  'what-the-qr-code-at-a-boook-property-does': `---
title: "What the QR code at a Boook property does"
description: "Some Boook properties carry a QR code. Here's where it goes, what you'll find there and why it points to four kinds of local services."
topic: qr-cross-sell
persona: turnover
tags: qr
date: 2026-12-06T13:20:00Z
---
If you've stayed at one of our properties, you might have seen a small printed sign with a QR code on it. It's easy to ignore, which is fine, but it's also quite useful, so it's worth a minute.

## Where it goes

Each property has its own code, and the address it carries is short on purpose. A short address means a simpler pattern, and a simpler pattern scans faster in a dim hallway. Scanning it takes you to a small page with four choices.

## The four choices

- Car rentals, for when you want a car for your stay, by the day or the week.
- Boat and jet ski rentals, for getting out on the water.
- Tickets for concerts, games, shows and attractions.
- Chauffeur service, for airport rides, nights out and events with a driver.

That's the whole list. We don't try to sell you everything, and we don't send you to ten different places.

## Why the partner links carry the property's name

When you pick one, the link to our partner includes a tag saying which property sent you. That lets the partner see where guests are coming from, and it lets us see which services people actually want at which properties. Nothing about you personally is in the tag.

## What it isn't

The code isn't a sales pitch and it isn't a requirement. It's a shortcut for the things guests ask about most. A short, simple page loads fast even on a weak signal, which matters in a stairwell with one bar.

It's also not a tracker of people.

It's not an ad that follows you around. Crawlers and previews aren't counted as guests, so the numbers we see reflect real people standing in a real hallway. And you never have to scan it. Everything about your stay works without it.

## Why we bother

People arrive at a short-stay property with a few open questions: how do I get around, what should we do tonight, how do we get from the airport? A card by the door that answers those in four taps is kinder than a long welcome binder nobody reads. If you've got a better idea for the four choices, the desk is happy to hear it.
`
};
