import { drawGame } from '@/server/game';

// The prize is drawn by the database before the game starts; the wheel only shows it. Every play wins.
export async function POST(req: Request): Promise<Response> {
  const body = (await req.json().catch(() => null)) as { game?: unknown } | null;
  const r = await drawGame(req.headers, body?.game);
  return 'error' in r ? Response.json(r, { status: 400 }) : Response.json(r.play ?? { off: true }, { headers: { 'cache-control': 'no-store' } });
}
