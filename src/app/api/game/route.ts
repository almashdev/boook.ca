import { DbRefusal, rpc } from '@/lib/db/repo';
import { visitorKey } from '@/server/visitor';

// The prize is drawn by the database before the game starts; the wheel only shows it. Every play wins.
export async function POST(req: Request): Promise<Response> {
  const visitor = await visitorKey(req.headers);
  if (!visitor) return Response.json({ error: 'The game could not start. Reload the page and try again.' }, { status: 400 });
  try {
    const body = (await req.json().catch(() => ({}))) as { game?: unknown };
    const game = typeof body.game === 'string' && /^[a-z]{3,12}$/.test(body.game) ? body.game : null;
    const play = await rpc<Record<string, unknown> | null>('game_draw', { p_visitor: visitor, p_game: game });
    return Response.json(play ?? { off: true }, { headers: { 'cache-control': 'no-store' } });
  } catch (e) {
    return Response.json({ error: e instanceof DbRefusal ? e.message : 'The game could not start. Please try again.' }, { status: 400 });
  }
}
