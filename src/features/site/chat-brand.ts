import { amountsIn, percentsIn, type BrandChat } from '@almash/kit/chat';
import type { Settings } from '@/server/public';
import { FAQ } from './faq';
import { cancelWords, chatAnswer, chatFaqs, QUICK, type ChatFacts } from './chat-answers';

// What this business says about itself, for the website's AI (REQ-142, server/site-ai.ts). It says only what stands here.
export function boookChat(f: ChatFacts, s: Pick<Settings, 'reply_promise'>, known: BrandChat['known'] = []): BrandChat {
  const facts = [
    ...QUICK.map((q) => [q, chatAnswer(q, f)]).filter(([, a]) => a).map(([q, a]) => `Q: ${q} A: ${a}`),
    ...FAQ.map((x) => `Q: ${x.question} A: ${x.answer}`),
    cancelWords(f.tiers),
    f.place ? `The place on this page: ${f.place.title}. It takes up to ${f.place.max_guests} guests. Amenities: ${f.place.amenities.join(', ')}. House rules: ${f.place.house_rules ?? 'on its page'}` : '',
    s.reply_promise ?? ''
  ].join('\n');
  return { brand: 'BOOOK', known, about: 'the assistant in the live chat of boook.ca, which rents out places to stay, cars and boats, and manages properties for their owners.', facts: () => facts,
    allowed: () => ({ cents: amountsIn(facts), percents: percentsIn(facts) }), faqs: chatFaqs(f), tools: {}, lead: async () => ({ ok: false }) };
}
