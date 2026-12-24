// Which addresses of boook.ca open the app on Android (app.json, intentFilters). Android cannot say "all but", and an
// address of the server itself (/sso, /api, /staff/app-handoff, a signed file) must stay in the browser: opening the app
// there would break the staff sign-in. So the list is made from the routes. routes.test.ts keeps app.json equal to it:
//   node --experimental-strip-types scripts/android-links.mjs
export type LinkData = { scheme: 'https'; host: string; path?: string; pathPrefix?: string };
/** Pages the server finishes and the app takes over: emailed sign-in links, and the unsubscribe link in every email. */
const MORE = ['/account-link/[token]', '/investor/in/[token]', '/my-stay/[id]', '/my-stay/[id]/[part]'];
export function androidLinks(routes: string[]): LinkData[] {
  const exact = new Set<string>(), prefix = new Set<string>();
  for (const r of [...routes, ...MORE]) { const i = r.indexOf('['); if (i < 0) exact.add(r); else prefix.add(r.slice(0, i)); }
  // "/book/" already covers "/book/a/b"
  const short = [...prefix].filter((p) => ![...prefix].some((q) => q !== p && p.startsWith(q))).sort();
  return ['boook.ca', 'www.boook.ca'].flatMap((host) => [
    ...[...exact].filter((p) => !short.some((q) => p.startsWith(q))).sort().map((path): LinkData => ({ scheme: 'https', host, path })),
    ...short.map((pathPrefix): LinkData => ({ scheme: 'https', host, pathPrefix }))
  ]);
}
