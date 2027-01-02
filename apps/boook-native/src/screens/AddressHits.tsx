import { useEffect, useRef, useState } from 'react';
import type { Answer } from '../api';
import { Button } from '../ui';

type Hit = { label: string; city_id: string | null };
/** Suggestions under a street address, from our own table (0289). Typing it in full always works; nothing shows when we have none. */
export function AddressHits({ value, ask, onPick }: { value: string; ask: (q: string) => Promise<Answer<Hit[]>>; onPick: (h: Hit) => void }) {
  const [hits, setHits] = useState<Hit[]>([]), done = useRef(value), turn = useRef(0);
  useEffect(() => {
    const q = value.trim(), n = ++turn.current, go = value !== done.current && /^\d+\S*\s+\S/.test(q);
    const t = setTimeout(async () => { const r = go ? await ask(q) : null; if (n === turn.current) setHits(r?.ok ? r.data : []); }, go ? 300 : 0);
    return () => clearTimeout(t);
    // the question is the caller's own function, new at every draw
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return <>{hits.map((h) => <Button key={h.label} kind="quiet" title={h.label} onPress={() => { done.current = h.label; setHits([]); onPick(h); }} />)}</>;
}
