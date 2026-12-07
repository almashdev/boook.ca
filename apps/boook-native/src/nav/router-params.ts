import { FLOW_PATHS } from './flows-paths.ts';

/** Route params for a flows screen: the :name parts of its pattern plus the query string. */
export function flowParams(name: string, href: string): Record<string, string> {
  const [pathPart, query = ''] = href.replace(/^https?:\/\/[^/]+/, '').replace(/#.*/, '').split('?');
  const clean = pathPart!.replace(/^\/+|\/+$/g, '').split('/');
  const out: Record<string, string> = {};
  FLOW_PATHS[name]!.split('/').forEach((seg, i) => { if (seg.startsWith(':')) out[seg.slice(1)] = decodeURIComponent(clean[i] ?? ''); });
  for (const [k, v] of new URLSearchParams(query)) out[k] = v;
  return out;
}

