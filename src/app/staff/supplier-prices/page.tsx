import '@almash/kit/sign-docs/sign-docs.css';
import '@almash/kit/supplier-quotes/supplier-quotes.css';
import type { QuoteBoard, QuoteStart, QuoteWords } from '@almash/kit/supplier-quotes';
import { SupplierQuotes } from '@almash/kit/supplier-quotes/SupplierQuotes';
import { Head } from '@/features/portal/ui';
import { door, requireStaff } from '@/server/session';

const WORDS: QuoteWords = { api: '/api/staff/supplier-quotes', kinds: [['trade', 'Repairs and trades'], ['store', 'Store'], ['other', 'Other']], buys: 'both', currencies: ['CAD', 'USD'] };

// Prices of suppliers side by side (REQ-112). A repair opens it with ?repair=, an item of the supplies with ?stock=.
export default async function SupplierPrices({ searchParams }: { searchParams: Promise<{ repair?: string; stock?: string }> }) {
  const staff = await requireStaff('/staff/supplier-prices');
  const sp = await searchParams, kind = sp.repair ? 'repair' : 'stock', id = String(sp.repair ?? sp.stock ?? '');
  const [board, from] = await Promise.all([door<QuoteBoard>(staff, 'staff_read', 'sourcing'), /^[0-9a-f-]{36}$/.test(id) ? door<QuoteStart | null>(staff, 'staff_read', 'sourcing_from', { kind, id }) : null]);
  // what is compared already is in the list below: the form opens only for something new
  const known = from && board.items.some((i) => !i.closed && (i.about?.href.endsWith(id) || i.title === from.title));
  return (<>
    <Head title="Supplier prices" lead="Add each supplier's price for the same thing and see them side by side." />
    <SupplierQuotes board={board} words={WORDS} start={from && !known ? from : undefined} />
  </>);
}
