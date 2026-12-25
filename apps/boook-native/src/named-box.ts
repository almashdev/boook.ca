import type { Outbox } from '@almash/kit/uploads';

/**
 * The upload queue under other group names. A kit form names its own group (a bug report: `bug:<key>`) and cannot know whose it
 * is; this app keeps the side and the account in every group's name (uploads.ts), so nothing goes out under another account.
 * `args`: what the waiting save of a group carries, with the group's real name.
 */
export function namedBox<T extends Outbox>(box: T, name: (group: string) => string, args: (group: string, args: unknown) => unknown): T {
  const made = new Map<string | symbol, unknown>();
  const byGroup = new Set<string | symbol>(['group', 'results', 'unsent', 'clear', 'line', 'show']);
  return new Proxy(box, {
    get(t, k) {
      const v = Reflect.get(t, k, t) as unknown;
      if (typeof v !== 'function') return v;
      // the same function each time: a screen that listens to the queue would start again on every draw
      if (!made.has(k)) {
        const f = v as (...a: unknown[]) => unknown;
        made.set(k, byGroup.has(k) ? (g: string, ...a: unknown[]) => f.call(t, name(g), ...a)
          : k === 'pick' ? (from: unknown, o: { group: string }) => f.call(t, from, { ...o, group: name(o.group) })
          : k === 'finishWhenSent' ? (i: { group: string; args: unknown }) => f.call(t, { ...i, group: name(i.group), args: args(name(i.group), i.args) })
          : f.bind(t));
      }
      return made.get(k);
    }
  });
}
