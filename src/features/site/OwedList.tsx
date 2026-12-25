import { OwedList as List } from '@almash/kit/payments/OwedList';
import type { OwedRow } from '@almash/kit/payments/owed';
import { day } from '@/lib/dates';
import { dollars } from '@/lib/money';
import { owedPay } from '@/server/actions/guest';

// The kit's "Still to pay" in this site's look. Pay is a form: the server asks the database for the amount again.
const LOOK = { box: 'bg-white border-2 border-[#C9A84C] p-5 mb-6 scroll-mt-28', head: 'flex flex-wrap items-baseline justify-between gap-2', title: 'text-xl font-bold', list: 'divide-y divide-gray-100', row: 'py-3 flex flex-wrap items-center justify-between gap-3',
  text: 'min-w-0 flex-1 basis-60', name: 'font-semibold', note: 'text-sm text-gray-600', due: 'text-sm font-medium', overdue: 'text-sm font-medium text-red-700', how: 'text-sm mt-1' };
export const OwedList = ({ rows, back }: { rows: OwedRow[]; back: string }) => (
  <List rows={rows} look={LOOK} day={day} money={(c) => dollars(c, true)} renderPay={(r) => (
    <form action={owedPay}><input type="hidden" name="key" value={r.key} /><input type="hidden" name="back" value={back} />
      <button className="px-6 py-3 min-h-11 bg-[#C9A84C] text-[#0A0A0A] font-bold">Pay {dollars(r.cents, true)}</button></form>)} />);
