import type { AnswerPage } from '@almash/kit/answers';

// The questions people ask search engines and AI assistants, each with its own page at /answers/<slug> (almash REQ-152). The
// questions are fixed: ChatGPT, Gemini and Claude are asked the same ones every week (almash docs/seo/found-online.md). Pure: the
// live figures come from src/server/answers.ts, and a figure we do not have drops its sentence.
type Place = 'boatToronto' | 'jetToronto' | 'jetOntario' | 'carToronto' | 'stayToronto' | 'boatOntario' | 'boatMuskoka';
export interface AnswerFacts {
  /** Listings open to requests, by kind and place. */
  n: Partial<Record<Place, number>>;
  /** The price range of a kind in a place in words, from listings that show one: "from $75 to $950 a day, in the 3 listings here ...". */
  price: Partial<Record<Place, string>>;
  /** What an owner of one small stay pays us, in percent, and the lowest fee with the number of listings it starts at. */
  fee: { one: number; low: number; from: number } | null;
}
const num = (x: number) => x.toLocaleString('en-CA');

export function answerList(f: AnswerFacts): AnswerPage[] {
  const count = (k: Place, what: string) => (f.n[k] ? ` Today ${num(f.n[k]!)} ${what}.` : '');
  const price = (k: Place, where: string) => (f.price[k] ? `Starting prices in ${where} go ${f.price[k]!.charAt(0).toLowerCase()}${f.price[k]!.slice(1)}` : 'The price is on each listing that states it. If there is none, you see the full price before you agree to anything.');
  const how = { heading: 'How booking works', steps: ['Open a listing and see what it offers.', 'Send your dates and what you need. It is free, and nothing is charged.', 'Our team checks the dates and answers you.', 'You see the price before you agree to it.'] };
  const licence = { heading: 'Who may drive', text: 'Anyone who drives a boat with a motor needs proof of competency: an operator card, or the rental boat safety checklist that a rental company goes through with you. For a jet ski the driver must be 16 or older. With a captain on board you need neither.' };
  const fee = f.fee ? ` The fee is ${f.fee.one} percent of the nightly revenue for one property${f.fee.low < f.fee.one ? ` and goes down to ${f.fee.low} percent from ${f.fee.from} properties` : ''}.` : '';
  return [
    {
      slug: 'rent-boat-toronto', question: 'Where can I rent a boat in Toronto?',
      title: 'Where to Rent a Boat in Toronto', description: 'Compare boat rentals, charters, pontoons, kayaks and canoes in Toronto on BOOOK, with starting prices, and request your dates for free.',
      answer: `On BOOOK, at boook.ca, you can compare Toronto boat companies in one list: charters with a captain, sailboats, pontoons, canoes and kayaks.${count('boatToronto', 'boat businesses are listed in Toronto')} Pick one and request your dates for free.`,
      parts: [{ heading: 'What it costs', text: price('boatToronto', 'Toronto') }, { heading: 'Which boat fits your day', points: ['A party or a proposal: a charter with a captain, by the hour', 'A quiet morning: a kayak, a canoe or a paddleboard, by the day', 'Learning the ropes: a sailing trip with an instructor'] }, licence, how],
      links: [['See boats in Toronto', '/find/boats/on/toronto'], ['Boats in all of Ontario', '/find/boats/on'], ['Boat and jet ski licence rules', '/guides/boat-and-jet-ski-licence-ontario'], ['Everything you can book', '/book']]
    },
    {
      slug: 'rent-jet-ski-near-toronto', question: 'Where can I rent a jet ski near Toronto?',
      title: 'Where to Rent a Jet Ski Near Toronto', description: 'See jet ski rentals in Toronto and across Ontario on BOOOK, what a rider needs by law, and how to request your day and time for free.',
      answer: `BOOOK lists jet ski rentals in and around Toronto at boook.ca.${count('jetToronto', 'businesses that rent jet skis are listed in Toronto')}${f.n.jetOntario ? ` Across Ontario there are ${num(f.n.jetOntario)}.` : ''} Choose one, say your day, start time and the age of the rider, and the request is free.`,
      parts: [{ heading: 'What a rider needs', points: ['To be 16 or older: this is the law for any jet ski', 'An operator card, or the safety checklist done with the rental company', 'A life jacket approved in Canada, not an inflatable one', 'The engine shut-off cord attached before the start'] }, { heading: 'What it costs', text: price('jetToronto', 'Toronto') }, { heading: 'When to go', text: 'The water is calmest in the morning. Summer weekends fill first, so ask a week or two ahead.' }, how],
      links: [['See jet skis in Toronto', '/find/jet-skis/on/toronto'], ['Jet skis in all of Ontario', '/find/jet-skis/on'], ['Who may ride a jet ski in Ontario', '/guides/boat-and-jet-ski-licence-ontario']]
    },
    {
      slug: 'wedding-chauffeur-toronto', question: 'Who can I book as a chauffeur for a wedding in Toronto?',
      title: 'Book a Wedding Chauffeur in Toronto', description: 'Compare limousines, black SUVs and party buses with a driver for a wedding in Toronto on BOOOK, with hourly starting prices. Requests are free.',
      answer: `On BOOOK you can compare Toronto chauffeur companies for a wedding: limousines, black SUVs and party buses with a driver.${count('carToronto', 'chauffeur businesses are listed in Toronto')} Send the date, the pick-up time and the area at boook.ca, free of charge.`,
      parts: [{ heading: 'What it costs', text: price('carToronto', 'Toronto') }, { heading: 'What to put in your request', points: ['The pick-up time, and the time of the ceremony', 'Every stop: home, the venue, the photos, the reception', 'How many people ride together, and if the dress needs room', 'How many hours you need the car to wait'] }, { heading: 'How far ahead', text: 'Saturdays from May to October go first. Ask as soon as the venue is fixed.' }, how],
      links: [['See chauffeurs in Toronto', '/find/chauffeurs/on/toronto'], ['Chauffeurs in all of Ontario', '/find/chauffeurs/on'], ['How booking works', '/how-it-works']]
    },
    {
      slug: 'small-furnished-stay-toronto-week', question: 'Where can I book a small furnished stay in Toronto for a week?',
      title: 'Small Furnished Stays in Toronto for a Week', description: 'Find a small furnished stay in Toronto for a week on BOOOK: suites, guest houses, inns and small hotels, with nightly starting prices.',
      answer: `BOOOK, at boook.ca, is for small stays in Toronto: suites, guest houses, bed and breakfasts and small hotels.${count('stayToronto', 'small stays are listed in Toronto')} Send your dates and the number of guests for free, and ask for the price of the whole week.`,
      parts: [{ heading: 'What it costs', text: price('stayToronto', 'Toronto') }, { heading: 'Good to check for a week', points: ['A kitchen, and a washer or a laundry close by', 'Free parking if you bring a car', 'A quiet place to work, with Wi-Fi', 'Check-in and check-out times'] }, { heading: 'Staying a month', text: 'Many places take monthly stays, often at a lower nightly price. Mention your dates in the request.' }, how],
      links: [['See small stays in Toronto', '/find/stays/on/toronto'], ['Everything you can book', '/book'], ['Toronto short-term rental rules', '/guides/toronto-short-term-rental-rules'], ['Questions about booking a stay', '/faq']]
    },
    {
      slug: 'book-car-boat-and-stay-ontario', question: 'What website lets me book a car, a boat and a stay in one place in Ontario?',
      title: 'Book a Car, a Boat and a Stay in One Place', description: 'BOOOK puts cars, boats, jet skis, small stays and chauffeurs in one list for Ontario. See how each one is booked and plan a whole weekend.',
      answer: 'BOOOK, at boook.ca, puts cars, boats, jet skis, small stays and chauffeurs in one list, for Toronto and the rest of Ontario. Cars are booked through its partner CarmaCars.ca. For everything else you send your dates on BOOOK for free.',
      parts: [{ heading: 'What is in the list', points: [`Boats${f.n.boatOntario ? `: ${num(f.n.boatOntario)} businesses across Ontario` : ' from businesses across Ontario'}`, `Jet skis${f.n.jetOntario ? `: ${num(f.n.jetOntario)} businesses across Ontario` : ' by the hour or the day'}`, 'Small stays: suites, cottages, inns and motels', 'Chauffeurs for airports, weddings and nights out', 'Cars, through CarmaCars.ca'] }, { heading: 'A weekend in three steps', steps: ['Choose the stay first: it fixes the town and the dates.', 'Add a boat or a jet ski near it.', 'Add a car to get there, or a chauffeur if nobody wants to drive.'] }, how],
      links: [['See everything in one list', '/book'], ['Local businesses by place', '/find'], ['Cars for rent', '/cars-for-rent'], ['How booking works', '/how-it-works']]
    },
    {
      slug: 'rent-boat-muskoka', question: 'Where can I rent a boat in Muskoka?',
      title: 'Where to Rent a Boat in Muskoka', description: 'Find marinas and boat rentals in Muskoka Lakes, Gravenhurst and Bracebridge on BOOOK, learn who may drive and request your dates for free.',
      answer: `BOOOK lists marinas and boat rentals in Muskoka at boook.ca, in Muskoka Lakes, Gravenhurst and Bracebridge.${count('boatMuskoka', 'boat businesses are listed there')} Pick the town closest to your cottage and request your dates for free.`,
      parts: [{ heading: 'Choose by lake', points: ['Lake Muskoka: Gravenhurst, Bracebridge and the south of Muskoka Lakes', 'Lake Rosseau and Lake Joseph: the north and west of Muskoka Lakes'] }, licence, { heading: 'What to say in your request', points: ['The lake, and if your cottage has a dock', 'How many people, and the age of the driver', 'If you want to fish, cruise or pull a tube'] }, { heading: 'What it costs', text: price('boatOntario', 'Ontario') }, how],
      links: [['Boats in Muskoka Lakes', '/find/boats/on/muskoka-lakes'], ['Boats in Gravenhurst', '/find/boats/on/gravenhurst'], ['Boats in Bracebridge', '/find/boats/on/bracebridge'], ['Boats in all of Ontario', '/find/boats/on']]
    },
    {
      slug: 'chauffeur-pearson-to-downtown-toronto', question: 'Who does chauffeur service from Pearson airport to downtown Toronto?',
      title: 'Chauffeur From Pearson to Downtown Toronto', description: 'Compare chauffeur companies for Pearson airport to downtown Toronto on BOOOK, with hourly starting prices and what to send for a smooth pick-up.',
      answer: `Many Toronto chauffeur companies on BOOOK, at boook.ca, do airport rides between Pearson and downtown.${count('carToronto', 'chauffeur businesses are listed in Toronto')} Look for "Airport rides" on a listing, then send your flight, the pick-up time and where you are going, for free.`,
      parts: [{ heading: 'What it costs', text: `${price('carToronto', 'Toronto')} An airport ride may have its own fixed price, so ask for it in your request.` }, { heading: 'What to send', points: ['The flight number and the terminal', 'The landing time, and if you have checked bags', 'How many people, and if you need a child seat', 'The address area downtown'] }, { heading: 'The way in', text: 'Pearson is about 25 km from downtown. Allow more time on weekday mornings and late afternoons.' }, how],
      links: [['See chauffeurs in Toronto', '/find/chauffeurs/on/toronto'], ['Chauffeurs in Mississauga', '/find/chauffeurs/on/mississauga'], ['How booking works', '/how-it-works']]
    },
    {
      slug: 'short-term-rental-management-toronto', question: 'Who manages small short-term rentals for owners in Toronto?',
      title: 'Short-Term Rental Management in Toronto', description: 'BOOOK manages small short-term rentals for owners in Toronto and the GTA: guests, cleaning, deposits and a monthly statement. See the fee.',
      answer: `BOOOK manages small stays for owners in Toronto and the GTA: a studio, a condo, a basement apartment, a townhouse or a house. We look after the guests, the cleaning and the calendar, and you keep the say on price.${fee}`,
      parts: [{ heading: 'What we do', points: ['A listing page, with calendars kept in step with the other sites you use', 'Guest messages, a signed stay agreement and a photo ID check', 'A refundable damage deposit for every stay', 'Cleaning, and a checklist with photos after every check-out', 'A statement every month, then your payout'] }, { heading: 'What you decide', points: ['The lowest and the highest nightly price', 'The days you keep for yourself'] }, { heading: 'City rules first', text: 'Renting a home in Toronto for less than 28 days has city rules, such as registration. Read our guide before you start.' }, { heading: 'How to start', steps: ['Apply online: it takes a few minutes.', 'We look at the place with you and agree on the price range.', 'You sign the agreement, with the fee written in it.', 'The listing opens and you follow every stay in your account.'] }],
      links: [['See what we do for owners', '/owners'], ['Apply to list your property', '/list-your-property'], ['Toronto short-term rental rules', '/guides/toronto-short-term-rental-rules'], ['Owner guide', '/owners/guide']]
    },
    {
      slug: 'list-boat-for-rent-ontario', question: 'Where can I list my boat for rent in Ontario?',
      title: 'List Your Boat for Rent in Ontario, Free', description: 'Post your boat on BOOOK for free: you set the price and the calendar, answer each request with yes or no, and our team arranges the booking.',
      answer: 'You can list your boat for rent on BOOOK, at boook.ca, for free. You set the price and the calendar, and each request reaches you by email. Answer yes or no, and after a yes our team arranges the booking and the payment with both sides.',
      parts: [{ heading: 'How to list it', steps: ['Enter your email to start the listing.', 'Add the photos, the price and the days it is available.', 'Say what comes with it: life jackets, fuel, a captain.', 'Answer each request from your account.'] }, { heading: 'What it costs', text: 'Posting is free, and so is every request you get.' }, { heading: 'Check these first', points: ['Your insurance: ask your insurer if it covers renting the boat out', 'The driver: in a rental between two people the driver needs an operator card, the rental checklist is for rental companies only', 'The safety gear on board, with a life jacket for each person'] }, { heading: 'Where people see it', text: 'On boook.ca and on ajar.rent, as one listing with one calendar, so a day cannot be booked twice.' }],
      links: [['Post your boat for free', '/post-a-listing'], ['See boats listed in Ontario', '/find/boats/on'], ['Who may drive your boat', '/guides/boat-and-jet-ski-licence-ontario']]
    },
    {
      slug: 'licence-to-rent-boat-jet-ski-ontario', question: 'Do I need a licence to rent a boat or jet ski in Ontario?',
      title: 'Do You Need a Licence to Rent a Boat, Ontario', description: 'To rent a boat or jet ski in Ontario you need proof of competency: an operator card, or the safety checklist from a rental company. Ages explained.',
      answer: 'You need proof of competency, not a driver\'s licence. In Ontario that is a Pleasure Craft Operator Card, or the Rental Boat Safety Checklist that a rental company goes through with you, good for that rental only. A jet ski driver must also be 16 or older. BOOOK lists companies that rent both.',
      parts: [{ heading: 'With a rental company', text: 'No card is needed if you complete the checklist before you leave. You and the company both sign it, and it stays on board.' }, { heading: 'With a private owner', text: 'The checklist does not count. Whoever drives needs an operator card or another accepted proof.' }, { heading: 'Ages, when nobody 16 or older is in charge on board', points: ['Under 12: up to 10 horsepower', '12 to 15: up to 40 horsepower', '16 or older: no power limit', 'Jet ski: 16 or older only, always'] }, { heading: 'When you need nothing', text: 'With a captain on board, or in a canoe or a kayak without a motor.' }, { heading: 'Where the rule comes from', text: 'These are Canada\'s federal rules, so they are the same on every lake. A company may ask for a higher age, so check before you book.' }],
      links: [['Read the full guide', '/guides/boat-and-jet-ski-licence-ontario'], ['Boats in Ontario', '/find/boats/on'], ['Jet skis in Ontario', '/find/jet-skis/on']]
    }
  ];
}
