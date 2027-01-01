import 'server-only';
import { answerList, type AnswerFacts } from '@/features/answers/list';
import { rangeText, type PublicKind } from '@/features/supply/words';
import { settings } from './public';
import { findList, findPrices } from './supply';

const PLACES = [['boatToronto', 'boat', ['toronto']], ['jetToronto', 'jet_ski', ['toronto']], ['jetOntario', 'jet_ski', null], ['carToronto', 'chauffeur', ['toronto']], ['stayToronto', 'stay', ['toronto']], ['boatOntario', 'boat', null], ['boatMuskoka', 'boat', ['muskoka-lakes', 'gravenhurst', 'bracebridge']]] as const satisfies ReadonlyArray<readonly [keyof AnswerFacts['n'], PublicKind, readonly string[] | null]>;

/** The answer pages with the figures of today: how many businesses are listed, their price ranges and the owner fee. */
export async function answers() {
  const count = (kind: PublicKind, town?: string) => findList({ kind, region: 'on', town, size: 1 }).then((r) => r.total).catch(() => 0);
  const [s, rows] = await Promise.all([settings(), Promise.all(PLACES.map(async ([key, kind, towns]) => {
    const [n, prices] = await Promise.all([towns ? Promise.all(towns.map((t) => count(kind, t))).then((x) => x.reduce((a, b) => a + b, 0)) : count(kind), towns && towns.length > 1 ? [] : findPrices(kind, 'on', towns?.[0])]);
    return { key, n, price: prices[0] ? rangeText(prices[0]) : undefined };
  }))]);
  const first = s.fee_tiers[0], last = s.fee_tiers.at(-1);
  return answerList({ n: Object.fromEntries(rows.map((r) => [r.key, r.n])), price: Object.fromEntries(rows.map((r) => [r.key, r.price])), fee: first && last ? { one: first.pct, low: last.pct, from: last.from } : null });
}
