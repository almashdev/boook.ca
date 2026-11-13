import { hubReachable } from '@/server/break-glass';

export const metadata = { title: 'Emergency sign-in', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
// The break-glass sign-in: only for the owner, only while the hub cannot be reached. Every use is recorded.
export default async function BreakGlassPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const up = await hubReachable();
  return (
    <main className="min-h-screen bg-[var(--surface)] grid place-items-center p-4">
      <div className="w-full max-w-sm bg-[var(--bg)] border border-[var(--black)] p-6">
        <h1 className="text-xl font-bold mb-2">Emergency sign-in</h1>
        {up ? <p className="text-sm">The hub is working. <a href="/sso/start" className="underline">Sign in there</a>.</p> : (<>
          <p className="text-sm text-[var(--text-2)] mb-4">For the owner, while the Almash hub cannot be reached. Every use is recorded and alerts the Admins.</p>
          {error && <p role="alert" className="mb-3 border-l-4 border-[var(--destructive)] p-2 text-sm">{error}</p>}
          <form action="/break-glass/sign-in" method="post" className="grid gap-3">
            <label className="text-sm font-medium" htmlFor="password">Password</label>
            <input id="password" name="password" type="password" required autoComplete="current-password" className="border border-[var(--grey-300)] p-2" />
            <label className="text-sm font-medium" htmlFor="code">Six-digit code</label>
            <input id="code" name="code" inputMode="numeric" pattern="[0-9 ]{6,7}" required autoComplete="one-time-code" className="border border-[var(--grey-300)] p-2" />
            <button className="px-4 py-2 bg-[var(--black)] text-[var(--white)] font-medium">Sign in</button>
          </form></>)}
      </div>
    </main>
  );
}
