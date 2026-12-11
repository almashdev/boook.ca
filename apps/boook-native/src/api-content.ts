import { createClient, query } from '@almash/kit/native-app/api-core';
import type { PageDoc } from '../../../src/features/mobile/blocks.ts';

// Typed calls for the content slice (server: src/server/mobile/content.ts). Pure TypeScript: runs under node --test.
export type { PageDoc, Block, Run, Board, Stat, Tone, CalculatorData } from '../../../src/features/mobile/blocks.ts';
export function createContentApi(base: string, build: number, getToken: () => Promise<string | null>, f?: Parameters<typeof createClient>[4]) {
  const c = createClient(base, build, 'x-boook-build', getToken, f);
  return { page: (path: string) => c.get<PageDoc>(`/content/page${query({ path })}`) };
}
export type ContentApi = ReturnType<typeof createContentApi>;
