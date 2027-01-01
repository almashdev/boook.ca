import { stop } from '@almash/kit/time';
import { View } from 'react-native';
import type { AdminProps } from './kit';
import { Badge, Button, H2, Line, ListPage, N, Note, P, Say, Section, T, sure, useAct, useForm } from './kit';
import type { Gsc } from '../../api-admin';
import { coverageLine, matches, pct1, pos1, when } from './logic';
import { connectGoogle } from './media';
import { space } from '../../theme';

export function Seo({ api }: AdminProps) {
  return (
    <ListPage title="SEO" lead="Every place page with a real property on it is offered to search. Give a city its population and coordinates from a source you can name, and its pages say more." searchable load={api.seo}
      header={(d, reload) => <Gsc api={api} g={d.gsc} reload={reload} />}
      build={(d, q, reload) => [
        { key: 'h-cities', node: <H2>Cities</H2> },
        ...d.seo.cities.filter((c) => matches(q, c.name, c.region)).map((c) => ({ key: `c${c.id}`, node: <City api={api} c={c} reload={reload} /> })),
        { key: 'h-cn', node: <P quiet>Off removes the city&apos;s place pages from the sitemap and answers 404 for them. Listings and data stay.</P> },
        { key: 'h-facts', node: <Section title="City facts">{d.seo.facts.length === 0 ? <P quiet>Cities appear here once they have a real listing. The 444 Ontario municipalities come from the province&apos;s official list.</P> : <P quiet>Enter only figures from a source you can name. Nothing here is estimated by the site.</P>}</Section> },
        ...d.seo.facts.filter((f) => matches(q, f.name, f.slug)).map((f) => ({ key: `f${f.slug}`, node: <Facts api={api} f={f} reload={reload} /> })),
        { key: 'h-pages', node: <Section title={`Indexed place pages (${d.seo.pages.length})`}>{d.seo.pages.length === 0 ? <P quiet>None yet. A page appears when a type has 3 real, live properties in a place.</P> : d.seo.pages.filter((p) => matches(q, p.title, p.path)).map((p) => <Line key={p.path} k={p.path} v={p.title} />)}</Section> },
        { key: 'indexnow', node: <Section title="IndexNow log">{d.seo.indexnow.length === 0 ? <P quiet>Nothing queued. A change to a real listing queues its pages.</P> : d.seo.indexnow.map((x, i) => <Line key={i} k={x.path} v={`Queued ${stop(when(x.queued_at))} ${stop(x.sent_at ? `Sent ${when(x.sent_at)}` : 'Waiting')} ${x.outcome ?? ''}`} />)}</Section> }
      ]} />
  );
}

function City({ api, c, reload }: { api: AdminProps['api']; c: { id: string; name: string; region: string; active: boolean; properties: number }; reload: () => Promise<void> }) {
  const a = useAct(reload);
  return (<Section title={`${c.name}, ${c.region}`}><P>{`${c.properties} real properties`}</P><Badge kind={c.active ? 'ok' : 'accent'}>{c.active ? 'On' : 'Off'}</Badge>
    <Button kind="quiet" title={c.active ? 'Turn pages off' : 'Turn pages on'} busy={a.busy} onPress={async () => { if (!c.active || await sure('Turn pages off?', `${c.name}'s place pages leave the sitemap and answer 404.`, 'Turn off')) a.run(() => api.setCity(c.id, !c.active), 'Saved.'); }} /><Say m={a.msg} /></Section>);
}

function Facts({ api, f, reload }: { api: AdminProps['api']; f: { slug: string; name: string; population: number | null; lat: number | null; lng: number | null }; reload: () => Promise<void> }) {
  const { v, set } = useForm({ population: f.population === null ? '' : String(f.population), lat: f.lat === null ? '' : String(f.lat), lng: f.lng === null ? '' : String(f.lng), source: '' }); const a = useAct(reload);
  return (
    <Section title={f.name}><Badge kind={f.population && f.lat ? 'ok' : 'warn'}>{f.population && f.lat ? 'Has facts' : 'No facts yet'}</Badge>
      <N label="Population" value={v.population} onChangeText={set('population')} /><T label="Latitude" value={v.lat} onChangeText={set('lat')} keyboardType="numbers-and-punctuation" /><T label="Longitude" value={v.lng} onChangeText={set('lng')} keyboardType="numbers-and-punctuation" />
      <T label="Source" placeholder="2021 census profile" value={v.source} onChangeText={set('source')} autoCapitalize="sentences" />
      <Button kind="quiet" title="Save" busy={a.busy} disabled={!v.source.trim()} onPress={() => a.run(() => api.saveFacts({ slug: f.slug, ...v }), 'Saved.')} /><Say m={a.msg} /></Section>
  );
}

function Gsc({ api, g, reload }: { api: AdminProps['api']; g: Gsc; reload: () => Promise<void> }) {
  const a = useAct(reload);
  const connected = g.link.status === 'connected';
  return (
    <View style={{ gap: space.m }}>
      <Section title="Search Console">
        {connected ? (<>
          <P>{`Connected. ${g.link.property ?? 'Property not picked yet'}, as ${g.link.account_email ?? 'a Google account'}.`}</P>
          <P>{`${g.link.clicks.toLocaleString('en-CA')} clicks, ${g.link.impressions.toLocaleString('en-CA')} shown, click rate ${pct1(g.link.ctr) || '0%'}, average position ${pos1(g.link.position) || 'none'}.${g.link.last_sync_at ? ` Last read ${when(g.link.last_sync_at)}, for ${g.link.window_start} to ${g.link.window_end}.` : ' Not read yet: the first read happens within an hour.'}${g.link.sitemap_at ? ` Sitemap sent ${stop(when(g.link.sitemap_at))}` : ''}`}</P>
          {g.link.last_error ? <Note kind="bad">{g.link.last_error}</Note> : null}
          <Button kind="quiet" title="Disconnect Google" busy={a.busy} onPress={async () => { if (await sure('Disconnect Google?', 'The site stops reading Search Console figures.', 'Disconnect')) a.run(() => api.gscDisconnect(), 'Disconnected.'); }} /><Say m={a.msg} />
        </>) : (<>
          <P>{g.link.status === 'error' ? 'Google no longer accepts the connection. Connect again.' : 'Not connected yet. Once connected, the site reads clicks, searches and index coverage once a day and sends the sitemap.'}</P>
          {g.link.last_error ? <Note kind="bad">{g.link.last_error}</Note> : null}
          <Button title="Connect Google" busy={a.busy} onPress={() => a.run(async () => {
            const r = await api.gscConnect();
            if (!r.ok) return r;
            const w = await connectGoogle(r.data.url, 'boook://admin-seo-connected');
            if (w === 'ok') return { ok: true as const, data: {} };
            const why: Record<string, string> = { scope: 'Google did not give the access the site needs. Connect again and tick every box.', vault: 'The site could not store the connection yet. Ask for the vault to be set up.', cancelled: 'Connecting was cancelled.', unavailable: 'Connecting is not available in this build of the app. Update BOOOK and try again.' };
            return { ok: false as const, code: 'refused', error: why[w] ?? 'Google could not be connected. Try again.' };
          }, 'Connected to Google.')} /><Say m={a.msg} />
          <P quiet>Google opens in your phone&apos;s browser and brings you back here. The site keeps the connection; the app never sees it.</P>
        </>)}
      </Section>
      {connected ? (<>
        <Section title="Index coverage">{Object.keys(g.coverage).length === 0 ? <P quiet>No page inspected yet. A few pages are inspected each day.</P> : <P>{coverageLine(g.coverage)}</P>}
          {g.not_indexed.map((p) => <Line key={p.path} k={p.path} v={`${p.state} (checked ${when(p.inspected_at)})`} />)}</Section>
        <Section title="Top pages">{g.pages.length === 0 ? <P quiet>No figures yet.</P> : g.pages.map((p) => <Line key={p.path} k={p.path} v={`${p.clicks} clicks, ${p.impressions} shown, click rate ${pct1(p.ctr)}, position ${pos1(p.position)}`} />)}</Section>
        <Section title="Top searches">{g.queries.length === 0 ? <P quiet>No figures yet.</P> : g.queries.map((p, i) => <Line key={i} k={`${p.query} on ${p.page}`} v={`${p.clicks} clicks, ${p.impressions} shown, position ${pos1(p.position)}`} />)}</Section>
        <Section title="Pages worth writing again">{g.rewrite.length === 0 ? <P quiet>None right now. A page lands here when it ranks at position 8 to 20, or is shown often and rarely clicked.</P> : g.rewrite.map((p) => <Line key={p.path} k={p.path} v={`${p.reason === 'position' ? 'Close to page one' : 'Shown, rarely clicked'}. Shown ${p.impressions}. Searches: ${p.queries.map((x) => x.query).join(', ')}`} />)}</Section>
      </>) : null}
    </View>
  );
}
