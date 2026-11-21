import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text } from 'react-native';
import { money, type StayRow } from '../api';
import { api } from '../session';
import { Card, Empty, Enter, Note, P, Screen, Skeleton, useTheme } from '../ui';
import { HIT, space } from '../theme';

const WORDS: Record<string, string> = { requested: 'Request sent', needs_info: 'We asked you a question', offered: 'Offer ready', accepted: 'Signed, waiting for payment', confirmed: 'Confirmed', checked_in: 'You are staying', checked_out: 'Checked out', completed: 'Completed', cancelled: 'Cancelled', declined: 'Not available' };
export function Stays({ open }: { open: (number: string) => void }) {
  const { c } = useTheme();
  const [rows, setRows] = useState<StayRow[] | null>(null); const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => { const r = await api.stays(); if (r.ok) { setRows(r.data); setErr(null); } else setErr(r.error); }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  return (
    <Screen>
      {err ? <Note kind="bad">{err}</Note> : null}
      {rows === null ? <Skeleton rows={4} height={80} /> : (
        <FlatList data={rows} keyExtractor={(r) => r.number} contentContainerStyle={{ gap: space.m }} refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
          ListEmptyComponent={<Empty title="No stays yet" body="When you ask for dates, your request and then your stay show here." />}
          renderItem={({ item, index }) => (
            <Enter index={index}>
              <Pressable accessibilityRole="button" style={{ minHeight: HIT }} onPress={() => open(item.number)}>
                <Card>
                  <Text numberOfLines={2} style={{ fontSize: 17, fontWeight: '700', color: c.text }}>{item.listing}</Text>
                  <P quiet>{`${item.check_in} to ${item.check_out}, ${WORDS[item.status] ?? item.status}, ${money(item.total_cents)}`}</P>
                </Card>
              </Pressable>
            </Enter>
          )} />
      )}
    </Screen>
  );
}
