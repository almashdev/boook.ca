/** What the shown cars miss, keep too long or price wrongly against their feed, in counts; null when they are the same. */
export function fleetDrift(shown: ReadonlyArray<{ id: string; daily_cad: number }>, feed: ReadonlyArray<{ id: string; daily_cad: number }>): string | null {
  const have = new Map(shown.map((c) => [c.id, c.daily_cad])), want = new Map(feed.map((c) => [c.id, c.daily_cad]));
  const missing = [...want.keys()].filter((id) => !have.has(id)).length, gone = [...have.keys()].filter((id) => !want.has(id)).length;
  const priced = [...want].filter(([id, p]) => have.has(id) && have.get(id) !== p).length, twice = shown.length - have.size;
  return missing + gone + priced + twice ? `${missing} missing, ${gone} no longer there, ${priced} with an old price, ${twice} shown twice` : null;
}
