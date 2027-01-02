import './portal.css';
import { Children, cloneElement, Fragment, isValidElement, Suspense, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { LookBar } from '@/features/look/LookBar';
import { ROLE_LABEL, type Look, type Role } from '@/server/session';
import { StaffGuide } from '@/features/guide-me/Help';
import { WhatsNew } from '@/features/whats-new/WhatsNew';
import { LiveRefresh } from './LiveRefresh';
import { StuckHelp } from '@/features/help/StuckHelp';
import { Assistant } from '@/features/assistant/Assistant';
import { dayClock } from '@/lib/clock';
import { VoiceEnhancer } from '@almash/kit/dictation/enhancer';
import { KeepPlace } from '@almash/kit/ui/keep-place';
import { BugReport } from './BugReport';
import { barFor, groupsFor, homeOf, youFor } from './nav';
import { FamilyNav, PortalNav } from './PortalNav';
import { MuteButton } from '@almash/kit/fx';
import { PageSeen } from '@almash/kit/alerts/seen';
import { seeAlerts } from '@/server/actions/alert-seen';
import { SaidOnce } from '@almash/kit/ui/said';
import { listData, type ListOptions, type SavedSorts } from '@almash/kit/list';
import { ListRows, ListTools, SortPrefs } from '@almash/kit/list/tools';
import '@almash/kit/list/list.css';

// The one portal shell for every staff role and for Admin, built on the kit's tokens (@almash/kit/ui/tokens.css) with
// BOOOK's brand values set in globals.css: black, gold and sand, square corners. No colour is typed here: every part
// reads a token, so the site and the portal change together. A status is always a word, never colour alone.
// The menu's pages and groups are in nav.ts, its look in portal.css.
export function Shell({ role, look, sorts, waits, children }: { role: Role; /** an Admin looks at the portal as this role */ look?: Look; sorts: SavedSorts; waits: number; children: ReactNode }) {
  const groups = groupsFor(role);
  return (
    <div className="portal min-h-dvh bg-[var(--surface)] text-[var(--text)]">
      {look && <LookBar what={look.what} until={look.until} inPortal />}
      <PortalNav home={homeOf(role)} role={ROLE_LABEL[role]} groups={groups} you={youFor(role)} bar={barFor(role)} search={role !== 'crew'} waits={waits} tools={<><MuteButton className="pn__tool pn__wide" /><WhatsNew /><BugReport /><StaffGuide role={role} /></>} />
      <main className="portal-main mx-auto max-w-7xl px-4 py-6"><FamilyNav groups={groups} /><SortPrefs saved={sorts}>{children}</SortPrefs></main>
      <VoiceEnhancer buttonClass="min-h-9 rounded border border-[var(--border)] px-3 text-sm font-semibold" />
      <LiveRefresh />
      <KeepPlace />
      {!look && <><Suspense fallback={null}><PageSeen seen={seeAlerts} /></Suspense>
      <StuckHelp role={role} />
      {role !== 'crew' && <Assistant />}</>}
    </div>
  );
}
/** (owner: "you can fit more than 2 buttons side by side on the top dash") a phone shows three Today tiles a row. */
export const TILE_GRID = 'grid grid-cols-3 gap-2 sm:grid-cols-2 sm:gap-3 md:grid-cols-5';
export { btn, btn2, input } from './styles';
export function Head({ title, lead, children }: { title: string; lead?: string; children?: ReactNode }) {
  return (<div className="flex flex-wrap items-end justify-between gap-3 mb-5"><div><h1 className="text-2xl md:text-3xl font-bold">{title}</h1>{lead && <p className="text-sm text-[var(--text-2)] mt-1">{lead.replace(/\b([ap]\.m\.)\./g, '$1')}</p>}</div><div className="flex flex-wrap gap-2">{children}</div></div>);
}
export function Flash({ sp }: { sp: { error?: string; ok?: string } }) {
  if (sp.error) return <p role="alert" className="mb-4 border-l-4 border-[var(--destructive)] bg-[var(--bg)] p-3 text-sm"><strong>Not done.</strong> {sp.error}</p>;
  if (sp.ok) return <SaidOnce text="Saved." params={['ok']} />;
  return null;
}
export const Card = ({ title, children, warn }: { title?: string; children: ReactNode; warn?: boolean }) => (
  <section className={`bg-[var(--bg)] border ${warn ? 'border-[var(--destructive)] border-l-4' : 'border-[var(--line)]'} p-4 mb-4`}>{title && <h2 className="font-bold text-lg mb-3">{title}</h2>}{children}</section>
);
export const Badge = ({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'gold' | 'dark' | 'warn' }) => (
  <span className={`inline-block px-2 py-0.5 text-xs font-semibold whitespace-nowrap first-letter:uppercase ${tone === 'gold' ? 'bg-[var(--accent)] text-[var(--black)]' : tone === 'dark' ? 'bg-[var(--black)] text-[var(--white)]' : tone === 'warn' ? 'bg-[var(--destructive)] text-[var(--white)]' : 'bg-[var(--grey-100)] text-[var(--grey-800)]'}`}>{children}</span>
);
export const statusTone = (s: string): 'plain' | 'gold' | 'dark' | 'warn' => (s === 'requested' || s === 'new' ? 'gold' : s === 'confirmed' || s === 'won' || s === 'checked_in' ? 'dark' : s === 'offered' || s === 'accepted' ? 'gold' : s === 'needs_info' ? 'warn' : 'plain');
export const words = (s: string | null | undefined) => (s ?? '').replace(/_/g, ' ').replace(/\betransfer\b/, 'e-transfer');
export const Empty = ({ children }: { children: ReactNode }) => <p className="not-last:mb-5 border border-dashed border-[var(--grey-300)] bg-[var(--bg)] p-6 text-center text-[var(--text-2)]">{children}</p>;
// the same words on the server and in the browser (the reference platform's Release 46)
export const when = (iso: string | null | undefined) => (iso ? dayClock(iso) : '');
/** A cell with nothing to read: the phone's card leaves its line out. */
const blank = (n: ReactNode): boolean => Children.toArray(n).every((x) => typeof x === 'string' && !x.trim());
/** Each row's cells learn their column's name, so a phone can show the row as a labelled card (portal.css .pt). */
function labelled(rows: ReactNode, head: string[]): ReactNode {
  return Children.map(rows, (row) => {
    if (!isValidElement<{ children?: ReactNode }>(row)) return row;
    if (row.type === Fragment) return <>{labelled(row.props.children, head)}</>;
    if (row.type !== 'tr') return row;
    const cells = Children.toArray(row.props.children).map((cell, i) => {
      if (!isValidElement<{ children?: ReactNode; colSpan?: number }>(cell) || cell.type !== 'td' || cell.props.colSpan) return cell;
      return cloneElement(cell as ReactElement<Record<string, unknown>>, { role: 'cell', 'data-label': head[i] ?? '', 'data-empty': blank(cell.props.children) ? '' : undefined }, <span className="pt__v">{cell.props.children}</span>);
    });
    return cloneElement(row as ReactElement<Record<string, unknown>>, { role: 'row' }, cells);
  });
}
/** A table on a computer, one labelled card a row on a phone. The roles keep it a table for screen readers when the cards are drawn.
 *  From 8 rows on it can be searched, filtered and sorted (@almash/kit/list); `list` says what the columns do not. */
export function Table({ head, children, list }: { head: string[]; children: ReactNode; list?: ListOptions }) {
  return (<ListTools data={listData(labelled(children, head), head, list)}><div className="not-last:mb-5 overflow-x-auto bg-[var(--bg)] border border-[var(--line)]"><table role="table" className="pt"><thead><tr role="row" className="text-left border-b border-[var(--line)] bg-[var(--grey-50)]">{head.map((h) => <th key={h} role="columnheader" scope="col" className="p-3 font-semibold whitespace-nowrap">{h}</th>)}</tr></thead><tbody><ListRows /></tbody></table></div></ListTools>);
}
/** A plain list of rows (<li>) with the same tools. The id is short, fixed and its own: the sort is remembered under it. */
export function Rows({ id, list, children, ...ul }: { id: string; list?: Omit<ListOptions, 'id'> } & ComponentProps<'ul'>) {
  return <ListTools data={listData(children, [], { ...list, id })}><ul {...ul}><ListRows /></ul></ListTools>;
}
