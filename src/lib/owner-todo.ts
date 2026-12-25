// The owner's one To do list: what to sign, what to add and what to check, each once (site and phone app).
export interface OwnerTodoIn {
  to_sign: Array<{ token: string; title: string; listing: string | null }>; properties: unknown[]; payouts_ready: boolean; bank_added?: boolean;
  data_checks: unknown;
}
export interface OwnerTodo { key: string; title: string; body: string; button: string; url: string; first: boolean; later?: string }
type Told = { key: string; title: string; body: string; url: string; severity?: string };
export function ownerTodo(h: OwnerTodoIn): OwnerTodo[] {
  const told = (Array.isArray(h.data_checks) ? h.data_checks : []) as Told[];
  return [
    ...h.to_sign.map((a) => ({ key: `sign:${a.token}`, title: `Sign the ${a.title.toLowerCase()}${a.listing ? ` for ${a.listing}` : ''}`, body: 'It takes a few minutes. Your copy stays under Documents.', button: 'Read and sign', url: `/owner/agreements/${a.token}`, first: true })),
    ...(h.properties.length === 0 ? [{ key: 'property', title: 'Add your first property', body: 'Start with its address.', button: 'Add a property', url: '/owner/properties/new', first: true }] : []),
    ...(!h.payouts_ready && !h.bank_added ? [{ key: 'payouts', title: 'Add your bank account', body: 'We pay each statement into it.', button: 'Set up payouts', url: '/owner/payouts', first: false }] : []),
    // the agreement and the bank account are above; an agreement not sent yet is ours to do
    ...told.filter((c) => c.key !== 'owner_agreement' && c.key !== 'owner_payout').map((c) => ({ key: c.key, title: c.title, body: c.body, button: c.url === '/owner/profile' ? 'Open my profile' : 'Open', url: c.url, first: false, ...(c.severity === 'warn' ? { later: c.key } : {}) }))
  ];
}
