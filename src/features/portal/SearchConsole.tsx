import { stop } from '@almash/kit/time';
import { rewriteReasonText } from '@almash/kit/seo';
import { gscConfig } from '@/integrations/search';
import { gscDisconnect } from '@/server/actions/staff';
import { Badge, btn, btn2, Card, Empty, Table, when } from './ui';

export interface Gsc {
  link: { status: string; account_email: string | null; property: string | null; last_sync_at: string | null; last_error: string | null; window_start: string | null; window_end: string | null
    clicks: number; impressions: number; ctr: number | null; position: number | null; sitemap_at: string | null; inspected_last: number }
  vault: boolean
  pages: Array<{ path: string; clicks: number; impressions: number; ctr: number | null; position: number | null }>
  queries: Array<{ query: string; page: string; clicks: number; impressions: number; position: number | null }>
  coverage: Record<string, number>; not_indexed: Array<{ path: string; state: string; inspected_at: string }>
  rewrite: Array<{ path: string; reason: string; impressions: number; position: number | null; queries: Array<{ query: string }> }>
}
const pct = (n: number | null) => (n === null ? '' : `${(n * 100).toFixed(1)}%`);
const pos = (n: number | null) => (n === null ? '' : Number(n).toFixed(1));
const BUCKET: Record<string, string> = { indexed: 'Indexed', crawled: 'Crawled, not indexed', discovered: 'Found, not crawled', unknown: 'Unknown to Google', other: 'Other' };
const td = 'p-3';

// Search Console for the Admin: figures read once a day by the site itself, index coverage and the pages worth writing again.
export function SearchConsole({ gsc, saved }: { gsc: Gsc; saved?: string }) {
  const connected = gsc.link.status === 'connected';
  const keys = !!gscConfig().keys;
  return (
    <>
      {saved === 'ok' && <p role="status" className="text-sm mb-3">Google Search Console is connected. The first figures arrive within a day.</p>}
      {saved && saved !== 'ok' && <p role="alert" className="text-sm font-medium mb-3">{saved === 'scope' ? 'Google did not get permission to read Search Console. Connect again and leave the Search Console box ticked.' : saved === 'vault' ? 'The token could not be stored. The database vault is not available.' : 'Google did not finish the connection. Try again.'}</p>}
      <Card title="Search Console">
        {connected ? (
          <>
            <p className="text-sm"><Badge tone="dark">Connected</Badge> {gsc.link.property ?? 'Property not picked yet'}, as {gsc.link.account_email ?? 'a Google account'}.</p>
            <p className="text-sm mt-2">{gsc.link.clicks.toLocaleString('en-CA')} clicks, {gsc.link.impressions.toLocaleString('en-CA')} shown, click rate {pct(gsc.link.ctr) || '0%'}, average position {pos(gsc.link.position) || 'none'}.
              {gsc.link.last_sync_at ? ` Last read ${when(gsc.link.last_sync_at)}, for ${gsc.link.window_start} to ${gsc.link.window_end}.` : ' Not read yet: the first read happens within an hour.'}{gsc.link.sitemap_at ? ` Sitemap sent ${stop(when(gsc.link.sitemap_at))}` : ''}</p>
            {gsc.link.last_error && <p className="text-sm font-medium mt-2">{gsc.link.last_error}</p>}
            <form action={gscDisconnect} className="mt-3"><input type="hidden" name="back" value="/admin/seo" /><button className={btn2}>Disconnect Google</button></form>
          </>
        ) : (
          <>
            <p className="text-sm">{gsc.link.status === 'error' ? 'Google no longer accepts the connection. Connect again.' : 'Not connected yet. Once connected, the site reads clicks, searches and index coverage once a day and sends the sitemap.'}</p>
            {gsc.link.last_error && <p className="text-sm font-medium mt-2">{gsc.link.last_error}</p>}
            {keys && gsc.vault && <form action="/admin/seo/connect" method="post" className="mt-3"><button className={btn}>Connect Google Search Console</button></form>}
            {!keys && <p className="text-sm mt-2">Owner step: add the Google client id and secret to the server. The Connect button appears here after that.</p>}
            {keys && !gsc.vault && <p className="text-sm mt-2">The database vault is not available here, so the token cannot be stored. It is available on the Almash server.</p>}
          </>)}
      </Card>
      {connected && (
        <>
          <Card title="Index coverage">
            {Object.keys(gsc.coverage).length === 0 ? <Empty>No page inspected yet. A few pages are inspected each day.</Empty> : <p className="text-sm">{Object.entries(gsc.coverage).map(([b, n]) => `${n} ${BUCKET[b] ?? b}`).join(', ')}.</p>}
            {gsc.not_indexed.length > 0 && <Table head={['Page', 'Google says', 'Checked']}>{gsc.not_indexed.map((p) => <tr key={p.path} className="border-b border-gray-100"><td className={td}>{p.path}</td><td className={td}>{p.state}</td><td className={td}>{when(p.inspected_at)}</td></tr>)}</Table>}
          </Card>
          <Card title="Top pages">{gsc.pages.length === 0 ? <Empty>No figures yet.</Empty> : <Table head={['Page', 'Clicks', 'Shown', 'Click rate', 'Position']}>{gsc.pages.map((p) => <tr key={p.path} className="border-b border-gray-100"><td className={td}>{p.path}</td><td className={td}>{p.clicks}</td><td className={td}>{p.impressions}</td><td className={td}>{pct(p.ctr)}</td><td className={td}>{pos(p.position)}</td></tr>)}</Table>}</Card>
          <Card title="Top searches">{gsc.queries.length === 0 ? <Empty>No figures yet.</Empty> : <Table head={['Search', 'Page', 'Clicks', 'Shown', 'Position']}>{gsc.queries.map((p, i) => <tr key={i} className="border-b border-gray-100"><td className={td}>{p.query}</td><td className={td}>{p.page}</td><td className={td}>{p.clicks}</td><td className={td}>{p.impressions}</td><td className={td}>{pos(p.position)}</td></tr>)}</Table>}</Card>
          <Card title="Pages worth writing again">{gsc.rewrite.length === 0 ? <Empty>None right now. Pages at position 8 to 20 or rarely clicked land here.</Empty> : <Table head={['Page', 'Why', 'Shown', 'Searches']}>{gsc.rewrite.map((p) => <tr key={p.path} className="border-b border-gray-100"><td className={td}>{p.path}</td><td className={td}>{rewriteReasonText(p.reason)}</td><td className={td}>{p.impressions}</td><td className={td}>{p.queries.map((x) => x.query).join(', ')}</td></tr>)}</Table>}</Card>
        </>)}
    </>
  );
}
