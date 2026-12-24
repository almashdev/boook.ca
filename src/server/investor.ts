import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { investorCookie, investorFeed, investorLibrary, investorMe, investorNoticesRead, type FeedItem, type InvestorDeps, type InvestorMe, type Library } from '@almash/kit/investor';
import type { DeckUpdate } from '@almash/kit/learn';
import updates from '@/content/investor-updates.json';
import { rpc } from '@/lib/db/repo';
import { env, SLUG } from '@/server/env';
import { ORIGIN } from '@/lib/site-seo';
import { THEME } from '../../emails/src/theme';
import { requireAdmin } from '@/server/session';

// The investor portal (kit investor; reference platform release 50, 4300 and 4301): BOOOK's own documents, and updates
// written for investors in src/content/investor-updates.json (the deck's release notes are staff words, so not those). The database decides everything through app.investor(p_name, p).
export const BUSINESS = THEME.name;
const SISTERS = ['CarmaCars', 'Ajar', 'EJAR', 'Boook', 'BuyBack', 'CleanGuys', 'Clean Guys', 'TokenRocket', 'PiggyBank', 'Zillions', 'AdRunners', 'Almash'].filter((b) => b !== 'Boook');
let deps: InvestorDeps | null = null;
export function investorDeps(): InvestorDeps {
  deps ??= {
    slug: SLUG, base: '/investor', secure: ORIGIN.startsWith('https://'),
    fileSecret: env('FILE_LINK_SECRET') ?? env('SESSION_SECRET') ?? '',
    brand: { name: THEME.name, origin: ORIGIN, accent: THEME.black, accentText: '#ffffff', footer: 'BOOOK, a brand of Almash Corp, Toronto, Ontario, Canada.', contactEmail: 'investors@boook.ca' },
    call: <T,>(name: string, p: Record<string, unknown>) => rpc<T>('investor', { p_name: name, p })
  };
  return deps;
}
export async function requireInvestorAdmin(): Promise<string> { return (await requireAdmin('/admin/investors')).id; }
export const currentInvestor = cache(async (): Promise<{ me: InvestorMe; cookie: string } | null> => {
  const cookie = (await cookies()).get(investorCookie(investorDeps()))?.value ?? null;
  const me = await investorMe(investorDeps(), cookie);
  return me && cookie ? { me, cookie } : null;
});
export async function requireInvestor(): Promise<{ me: InvestorMe; cookie: string }> {
  const s = await currentInvestor();
  if (!s) redirect('/investor/sign-in');
  return s;
}
export const readLibrary = (cookie: string): Promise<Library> => investorLibrary(investorDeps(), cookie);
export const markNoticesRead = (cookie: string): Promise<void> => investorNoticesRead(investorDeps(), cookie);
export const investorFeedItems = (): FeedItem[] => investorFeed(updates as DeckUpdate[], { brands: SISTERS });
