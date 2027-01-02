import { btn } from '@/features/portal/ui';
import { staffTermsAck } from '@/server/actions/staff';
import { door, type Staff } from '@/server/session';

// The "We've updated our terms" pop-up for staff: one tap, logged (the staff side of the every-portal notice). REQ-178
// (CarmaCars 936d6d5b): what changed in plain words, the full text one tap away, one button, Accept new terms.
export async function StaffTerms({ staff, back }: { staff: Staff; back: string }) {
  if (staff.look) return null;
  const t = await door<{ id: number; title: string; summary: string; url: string } | null>(staff, 'staff_read', 'terms_pending').catch(() => null);
  if (!t) return null;
  return (<div className="fixed inset-0 z-50 bg-[rgb(0_0_0/0.5)] flex items-end sm:items-center justify-center p-4 overscroll-contain" data-testid="staff-terms-popup">
    <section role="dialog" aria-modal="true" aria-labelledby="sterms-h" className="bg-[var(--bg)] text-[var(--text)] max-w-lg w-full p-6 shadow-xl">
      <h2 id="sterms-h" className="text-xl font-bold mb-2">We&apos;ve updated our terms</h2>
      <p className="font-semibold">{t.title}</p><p className="text-sm text-[var(--text-2)] mt-1 whitespace-pre-line">{t.summary}</p>
      <p className="text-sm mt-2"><a href={t.url} target="_blank" rel="noopener" className="underline">Read it in full</a></p>
      <form action={staffTermsAck} className="mt-4"><input type="hidden" name="id" value={t.id} /><input type="hidden" name="back" value={back} /><p className="text-sm mb-3">By tapping the button you accept the updated {t.title}.</p><button className={btn} autoFocus>Accept new terms</button></form>
    </section></div>);
}
