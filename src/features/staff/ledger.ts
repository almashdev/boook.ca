import { ledgerTables as tables, type LedgerTable } from '@almash/kit/ledger';
import { dollars } from '@/lib/money';

// BOOOK's books are the @almash/ledger package (@almash/kit/ledger): this file only gives it BOOOK's words and money.
export { VIEWS, isDay, isView, ledgerCsv, type LedgerTable, type LedgerView } from '@almash/kit/ledger';
/** The tables for one view. `plain` writes amounts as 1234.56 (for the CSV), else as money. */
export const ledgerTables = (d: Record<string, unknown>, plain = false): LedgerTable[] => tables(d, plain, { party: 'Owner, partner or staff', payee: 'Owner or partner', money: (c) => dollars(c, true) });
