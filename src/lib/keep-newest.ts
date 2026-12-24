/** Puts a value in a map that holds at most `max` entries: the one written longest ago goes first. */
export function keepNewest<V>(kept: Map<string, V>, key: string, value: V, max: number): void {
  kept.delete(key);
  if (kept.size >= max) kept.delete(kept.keys().next().value!);
  kept.set(key, value);
}
