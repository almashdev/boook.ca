import { llmsFull } from '@almash/kit/seo';
import { entityFacts } from '@/server/llms';

export const dynamic = 'force-dynamic';
export async function GET(): Promise<Response> {
  return new Response(llmsFull(await entityFacts()), { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
