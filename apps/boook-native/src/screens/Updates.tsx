import { useCallback, useEffect, useState } from 'react';
import { FlatList, Linking, Pressable, RefreshControl, Text } from 'react-native';
import type { Update } from '../api';
import { api } from '../session';
import { Card, Empty, Enter, Note, P, Screen, Skeleton, useTheme } from '../ui';
import { HIT, SITE, space } from '../theme';

export function Updates() {
  const { c } = useTheme();
  const [rows, setRows] = useState<Update[] | null>(null); const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => { const r = await api.updates(); if (r.ok) { setRows(r.data); setErr(null); } else setErr(r.error); }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  return (
    <Screen>
      {err ? <Note kind="bad">{err}</Note> : null}
      {rows === null ? <Skeleton rows={5} height={64} /> : (
        <FlatList data={rows} keyExtractor={(r) => String(r.id)} contentContainerStyle={{ gap: space.m }} refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
          ListEmptyComponent={<Empty title="All caught up" body="Offers, bookings, check-in details and payouts show here as they happen." />}
          renderItem={({ item, index }) => (
            <Enter index={index}>
              <Pressable accessibilityRole={item.url ? 'link' : undefined} style={{ minHeight: HIT }} onPress={() => item.url && Linking.openURL(item.url.startsWith('http') ? item.url : `${SITE}${item.url}`)}>
                <Card><Text numberOfLines={3} style={{ fontSize: 16, fontWeight: item.read ? '500' : '700', color: c.text }}>{item.title}</Text>{item.body ? <P quiet>{item.body}</P> : null}</Card>
              </Pressable>
            </Enter>
          )} />
      )}
    </Screen>
  );
}
