'use client';
import '@almash/kit/guide-me/guide-me.css';
import { GuideMe } from '@almash/kit/guide-me/coach';
import { FLOWS } from './flows';

// Guide me (0051, as the Almash site has it): in the staff header for each staff role's workflows, and in the guest's
// account for theirs (the run is kept for the signed-in person by /api/guide-me).
const BASES = [''];
export function StaffGuide({ role }: { role: string }) {
  return <GuideMe flows={FLOWS} portal="staff" admin={role === 'admin'} functions={[role]} bases={BASES} buttonClass="inline-flex items-center gap-1.5 text-sm text-white/80 underline" quietClass="text-sm text-white/80 underline" />;
}
export function GuestGuide() {
  return <GuideMe flows={FLOWS} portal="account" people="guest" bases={BASES} endpoint="/api/guide-me?as=guest" buttonClass="px-4 py-2 border border-[#0A0A0A] text-sm font-medium bg-white" quietClass="px-4 py-2 border border-[#0A0A0A] text-sm font-medium bg-white" />;
}
