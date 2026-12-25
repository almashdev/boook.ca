// The sides of the app and the tabs of each. Pure, so node --test checks them.
export type Mode = 'guest' | 'owner' | 'staff' | 'investor' | 'partner';
export const MODE_WORDS: Record<Mode, string> = { guest: 'Guest', owner: 'Property owner', staff: 'Staff', investor: 'Investor', partner: 'Partner' };
/** The sides this person has. Everyone can look for a place to stay. */
export const modesFor = (p: { owner: boolean; staff: unknown; investor: boolean; partner: unknown }): Mode[] => ['guest', ...(p.owner ? ['owner' as const] : []), ...(p.staff ? ['staff' as const] : []), ...(p.investor ? ['investor' as const] : []), ...(p.partner ? ['partner' as const] : [])];
/** The side the app opens on: the last one used while the person still has it, else the one they work in. */
export function startMode(have: Mode[], saved: string | null): Mode {
  if (saved && have.includes(saved as Mode)) return saved as Mode;
  return have.includes('staff') ? 'staff' : have.includes('owner') ? 'owner' : have.includes('investor') && have.length === 2 ? 'investor' : 'guest';
}
