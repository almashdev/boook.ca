// How long staff pages take to open (0277, kit page-time): the route and the milliseconds, never a person or a record.
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { watchPages } = await import('@almash/kit/page-time');
    watchPages({ save: async (rows) => (await import('@/lib/db/repo')).rpc('page_time_add', { p: rows }) });
  }
}

// The server's own request errors (0057; CarmaCars release 50, 4701): kept beside the browser's crashes, one To do per
// error, read by self-healing. Not-found and redirect signals are left out (kit serverErrorRow). A database error can
// carry a guest's email or phone number and kit 0.2.1 serverErrorRow keeps the message as it is, so it is masked here.
// A role refusal (database code 42501) is an answer, not a crash: it opens no To do.
export async function onRequestError(err: unknown, request: { path?: string }) {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if ((err as { code?: unknown } | null)?.code === '42501') return;
  const { serverErrorRow } = await import('@almash/kit/client-error');
  const row = serverErrorRow(err, request);
  if (!row) return;
  const [{ rpc }, { maskPersonal }] = await Promise.all([import('@/lib/db/repo'), import('@almash/kit/db')]);
  await rpc('site_error_log', { p: { ...row, message: maskPersonal(row.message) } }).catch(() => {});
}
