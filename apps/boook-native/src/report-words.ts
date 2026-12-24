/** The words of a fault that are safe to send: long numbers, addresses and links are taken out. */
export function errorWords(e: unknown): string {
  const m = e instanceof Error ? `${e.name}: ${e.message}` : typeof e === 'string' ? e : 'Error';
  return m.replace(/https?:\/\/\S+/g, '[link]').replace(/[^\s@]+@[^\s@]+/g, '[email]').replace(/[A-Za-z0-9_-]{24,}/g, '[id]').replace(/\d{6,}/g, '[number]').slice(0, 300);
}
