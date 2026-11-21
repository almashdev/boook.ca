import { useEffect, useState } from 'react';
import { Image, ScrollView, Share } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { money } from '../api';
import { api } from '../session';
import { Button, Card, H1, Note, P, Screen, Skeleton } from '../ui';
import { SITE } from '../theme';

type Detail = { slug: string; title: string; location_label?: string; price_cents?: number; images?: string[]; description?: string | null; max_guests?: number; bedrooms?: number | null };
// One place. Requests and booking open on the site (the offer, the agreement and the payment page), in the in-app browser.
export function Place({ slug }: { slug: string }) {
  const [p, setP] = useState<Detail | null>(null); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api.place(slug).then((r) => (r.ok ? setP(r.data as Detail) : setErr(r.error))); }, [slug]);
  if (err) return <Screen><Note kind="bad">{err}</Note></Screen>;
  if (!p) return <Screen><Skeleton rows={1} height={260} /><Skeleton rows={3} height={24} /></Screen>;
  return (
    <ScrollView><Screen>
      {p.images?.[0] ? <Image source={{ uri: p.images[0].startsWith('http') ? p.images[0] : `${SITE}${p.images[0]}` }} accessibilityIgnoresInvertColors accessibilityLabel={`Photo of ${p.title}`} alt={`Photo of ${p.title}`} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 8 }} /> : null}
      <H1>{p.title}</H1>
      <P quiet>{[p.location_label, p.max_guests ? `sleeps ${p.max_guests}` : null, p.price_cents ? `from ${money(p.price_cents)} a night` : null].filter(Boolean).join(' · ')}</P>
      {p.description ? <Card><P>{p.description}</P></Card> : null}
      <Button title="Check dates and ask to book" onPress={() => WebBrowser.openBrowserAsync(`${SITE}/book/${encodeURIComponent(p.slug)}`)} />
      <Button kind="quiet" title="Share this place" onPress={() => Share.share({ message: `${p.title} on BOOOK: ${SITE}/book/${p.slug}` })} />
    </Screen></ScrollView>
  );
}
