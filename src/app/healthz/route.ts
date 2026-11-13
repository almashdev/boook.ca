// Container health: the process answers. The deploy check reads /api/health (database and schema marker).
export const dynamic = 'force-dynamic';
export const GET = () => new Response('ok', { headers: { 'cache-control': 'no-store' } });
