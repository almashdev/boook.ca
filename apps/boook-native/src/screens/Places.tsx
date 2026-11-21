import { useCallback, useEffect, useState } from 'react';
import { FlatList, Image, Pressable, RefreshControl, Text } from 'react-native';
import { money, type Place } from '../api';
import { api } from '../session';
import { Card, Empty, Enter, Note, P, Screen, Skeleton, useTheme } from '../ui';
import { HIT, SITE, space } from '../theme';

export function Places({ open }: { open: (slug: string) => void }) {
  const { c } = useTheme();
  const [rows, setRows] = useState<Place[] | null>(null); const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => { const r = await api.places(); if (r.ok) { setRows(r.data); setErr(null); } else setErr(r.error); }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  return (
    <Screen>
      {err ? <Note kind="bad">{err}</Note> : null}
      {rows === null ? <Skeleton rows={3} height={220} /> : (
        <FlatList data={rows} keyExtractor={(r) => r.slug} contentContainerStyle={{ gap: space.m }} refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
          ListEmptyComponent={<Empty title="No places yet" body="New places show here as soon as they are live." />}
          renderItem={({ item, index }) => (
            <Enter index={index}>
              <Pressable accessibilityRole="button" accessibilityLabel={item.title} style={{ minHeight: HIT }} onPress={() => open(item.slug)}>
                <Card>
                  {item.images?.[0] ? <Image source={{ uri: item.images[0].startsWith('http') ? item.images[0] : `${SITE}${item.images[0]}` }} accessibilityIgnoresInvertColors accessibilityLabel={`Photo of ${item.title}`} alt={`Photo of ${item.title}`} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 4 }} /> : null}
                  <Text numberOfLines={2} style={{ fontSize: 17, fontWeight: '700', color: c.text }}>{item.title}</Text>
                  <P quiet>{[item.location_label, item.price_cents ? `from ${money(item.price_cents)} a night` : null].filter(Boolean).join(', ')}</P>
                </Card>
              </Pressable>
            </Enter>
          )} />
      )}
    </Screen>
  );
}
