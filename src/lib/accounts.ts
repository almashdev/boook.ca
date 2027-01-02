// The Admin's page Accounts (0290, 0291): who has an account, looking at one, and joining two records of one person. Read by the site and the app.
export interface AccountRow { id: string; name: string | null; email: string | null; phone: string | null; proven: boolean; /** other addresses and numbers of this person, from a record that was joined */ also: string[]; since: string; kind: 'guest' | 'owner' | 'business'; owner_id: string | null; stays: number; last_id: string | null }
export interface PartnerRow { id: string; name: string; email: string; phone: string | null; status: string }
export interface Accounts { people: AccountRow[]; partners: PartnerRow[]; looks: Array<{ by: string | null; what: string; at: string; until: string; open: boolean }>; minutes: number }
export type MergeSide = AccountRow & { moves: Array<[string, number]> };
export interface Merge { stop: string | null; keep: MergeSide | null; drop: MergeSide | null; contact: MergeContact | null }
/** What signs in and what we call after the join. `lost` is an address nobody proved: it stops. */
export interface MergeContact { signin: string | null; proven: boolean; also: string[]; lost: string | null; phone: string | null; also_phones: string[] }
export const KIND: Record<AccountRow['kind'], string> = { guest: 'Guest', owner: 'Property owner', business: 'Local business' };
export const nameOf = (a: { name: string | null }) => a.name?.trim() || 'No name';
/** "Stays 2, Leads 1", without what is zero. */
export const movesIn = (m: MergeSide): string => m.moves.filter(([, n]) => n !== 0).map(([w, n]) => `${w} ${n}`).join(', ') || 'Nothing but the contact details';
export const MERGE_WHAT = 'Everything of the second record moves to the one you keep: stays, payments, messages, reviews, points and updates. The empty record closes and its devices are signed out. The address that signs in gets an email, and so does a second one that is proven. It cannot be undone.';
/** After the join, in words: which address signs in, which one stops, and every number we still know the person by. */
export const contactAfter = (c: MergeContact, phone: (p: string) => string): string[] => [
  c.signin ? `Signs in with ${c.signin}${c.proven ? '' : ', which is not proven yet. Check with the person that it is theirs'}.` : 'No email: nobody can sign in yet.',
  c.also.length ? `Also signs in with ${c.also.join(' and ')}.` : '',
  c.lost ? `${c.lost} was never proven, so it does not sign in and is not kept.` : '',
  c.phone ? `Phone: ${phone(c.phone)}.` : '', c.also_phones.length ? `Calls from ${c.also_phones.map(phone).join(' and ')} still find this person.` : ''].filter(Boolean);
export const alsoLine = (a: AccountRow, phone: (p: string) => string): string => (a.also.length ? `also ${a.also.map((x) => (x.includes('@') ? x : phone(x))).join(', ')}` : '');
export const LOOK_WHAT = (minutes: number) => `You see the account as the person sees it, and you can change nothing. Door codes, ID pictures and payout numbers stay hidden. It ends by itself after ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}, and the log keeps who looked and when.`;
