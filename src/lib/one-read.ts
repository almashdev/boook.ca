/** One read per key at a time: who asks while it runs gets the same answer, so a crowd on a fresh page costs one read, not one each. */
export function oneRead<T>(running: Map<string, Promise<unknown>>, key: string, load: () => Promise<T>): Promise<T> {
  const on = running.get(key) as Promise<T> | undefined;
  if (on) return on;
  const p = load().finally(() => { running.delete(key); });
  running.set(key, p);
  return p;
}
