import Link from 'next/link';
import type { ReactNode } from 'react';
import { ROLE_LABEL, type Role } from '@/server/session';

// The one portal shell for every staff role and for Admin: BOOOK's own look (black, gold, sand, square corners).
// A status is always a word, never colour alone.
const NAV: Array<{ href: string; label: string; roles?: Role[] }> = [
  { href: '/staff', label: 'Today' }, { href: '/staff/requests', label: 'Requests' }, { href: '/staff/calendar', label: 'Calendar' },
  { href: '/staff/leads', label: 'Leads' }, { href: '/staff/phone', label: 'Phone' }, { href: '/staff/visitors', label: 'Visitors' },
  { href: '/staff/alerts', label: 'Alerts' }, { href: '/staff/activity', label: 'Activity' },
  { href: '/admin/listings', label: 'Listings', roles: ['admin'] }, { href: '/admin/seo', label: 'SEO', roles: ['admin'] },
  { href: '/admin/email', label: 'Email log', roles: ['admin'] }, { href: '/admin/settings', label: 'Settings', roles: ['admin'] }, { href: '/admin/staff', label: 'Staff', roles: ['admin'] }
];
export function Shell({ role, current, children }: { role: Role; current: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F5F3F0] text-[#0A0A0A]">
      <header className="bg-[#0A0A0A] text-white">
        <div className="mx-auto max-w-7xl px-4 py-3 flex items-center justify-between gap-4">
          <Link href="/staff" className="font-bold tracking-[0.3em]">BOO<span className="text-[#C9A84C]">O</span>K <span className="font-normal tracking-normal text-white/60 text-sm">{ROLE_LABEL[role]}</span></Link>
          <form action="/sso/logout" method="post"><button className="text-sm text-white/80 underline">Sign out</button></form>
        </div>
        <nav aria-label="Portal" className="mx-auto max-w-7xl px-4 flex gap-1 overflow-x-auto">
          {NAV.filter((n) => !n.roles || n.roles.includes(role)).map((n) => {
            const on = n.href === '/staff' ? current === '/staff' : current.startsWith(n.href);
            return <Link key={n.href} href={n.href} aria-current={on ? 'page' : undefined} className={`px-3 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 ${on ? 'border-[#C9A84C] text-white' : 'border-transparent text-white/60 hover:text-white'}`}>{n.label}</Link>;
          })}
        </nav>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
export function Head({ title, lead, children }: { title: string; lead?: string; children?: ReactNode }) {
  return (<div className="flex flex-wrap items-end justify-between gap-3 mb-5"><div><h1 className="text-2xl md:text-3xl font-bold">{title}</h1>{lead && <p className="text-sm text-gray-600 mt-1">{lead}</p>}</div><div className="flex flex-wrap gap-2">{children}</div></div>);
}
export function Flash({ sp }: { sp: { error?: string; ok?: string } }) {
  if (sp.error) return <p role="alert" className="mb-4 border-l-4 border-red-600 bg-white p-3 text-sm"><strong>Not done.</strong> {sp.error}</p>;
  if (sp.ok) return <p role="status" className="mb-4 border-l-4 border-[#C9A84C] bg-white p-3 text-sm">Saved.</p>;
  return null;
}
export const Card = ({ title, children, warn }: { title?: string; children: ReactNode; warn?: boolean }) => (
  <section className={`bg-white border ${warn ? 'border-red-600 border-l-4' : 'border-gray-200'} p-4 mb-4`}>{title && <h2 className="font-bold text-lg mb-3">{title}</h2>}{children}</section>
);
export const Badge = ({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'gold' | 'dark' | 'warn' }) => (
  <span className={`inline-block px-2 py-0.5 text-xs font-semibold ${tone === 'gold' ? 'bg-[#C9A84C] text-[#0A0A0A]' : tone === 'dark' ? 'bg-[#0A0A0A] text-white' : tone === 'warn' ? 'bg-red-600 text-white' : 'bg-gray-100 text-gray-800'}`}>{children}</span>
);
export const statusTone = (s: string): 'plain' | 'gold' | 'dark' | 'warn' => (s === 'requested' || s === 'new' ? 'gold' : s === 'confirmed' || s === 'won' ? 'dark' : s === 'needs_info' ? 'warn' : 'plain');
export const words = (s: string | null | undefined) => (s ?? '').replace(/_/g, ' ');
export const Empty = ({ children }: { children: ReactNode }) => <p className="border border-dashed border-gray-300 bg-white p-6 text-center text-gray-600">{children}</p>;
export const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString('en-CA', { timeZone: 'America/Toronto', dateStyle: 'medium', timeStyle: 'short' }) : '');
export const btn = 'px-4 py-2 bg-[#0A0A0A] text-white text-sm font-medium';
export const btn2 = 'px-4 py-2 border border-[#0A0A0A] text-sm font-medium bg-white';
export const input = 'border border-gray-300 p-2 text-sm bg-white w-full';
export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (<div className="overflow-x-auto bg-white border border-gray-200"><table className="w-full text-sm"><thead><tr className="text-left border-b border-gray-200 bg-gray-50">{head.map((h) => <th key={h} scope="col" className="p-3 font-semibold whitespace-nowrap">{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>);
}
