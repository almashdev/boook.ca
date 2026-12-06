// How BOOOK renders the @almash/ledger templates (@almash/kit/ledger). One place, used to write the migration and by the
// test that keeps the migration equal to the package. BOOOK's payment table is its own (not the kit's), so it renders
// the core and the chart; its posting (stays, charges, refunds, tips, commissions, payouts) is in its own migration.
export const LEDGER_PARAMS = {
  TZ: 'America/Toronto', STAFF_TABLE: 'app.staff', PARTY_TABLE: 'app.ledger_party', PAYABLE_CODE: '2000', PAYABLE_NAME: 'Owner and partner payouts payable',
  CURRENCY_SQL: "'CAD'::text", TO_BASE_SQL: 'p_cents', ACCOUNTING_URL: '/staff/accounting',
};
export const BEGIN = '-- >>> @almash/ledger (rendered, do not edit by hand)';
export const END = '-- <<< @almash/ledger';
export async function ledgerSql() {
  const { render, LEDGER_VERSION } = await import('../node_modules/@almash/kit/bin/ledger-render.mjs');
  return { version: LEDGER_VERSION, sql: `${render('core', LEDGER_PARAMS)}\n${render('chart-ca', LEDGER_PARAMS)}` };
}
