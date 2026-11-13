import { internalHandler } from '@/server/internal';

export const dynamic = 'force-dynamic';
export const GET = (req: Request) => internalHandler()(req);
export const POST = GET;
