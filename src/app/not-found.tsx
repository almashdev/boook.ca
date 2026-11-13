import Link from 'next/link';

export const metadata = { title: 'Page not found | BOOOK', robots: { index: false, follow: true } };
export default function NotFound() {
  return (
    <main className="min-h-screen bg-[#0A0A0A] text-white flex items-center"><div className="container mx-auto px-6 max-w-xl">
      <p className="text-2xl font-bold tracking-widest mb-8"><Link href="/">BOO<span className="text-[#C9A84C]">O</span>K</Link></p>
      <h1 className="text-4xl font-bold mb-3">This page has moved on</h1>
      <p className="text-white/70 text-lg mb-8">The address may be old or mistyped. Everything we rent and manage is one tap away.</p>
      <p className="flex flex-wrap gap-3"><Link href="/book" className="px-6 py-3 bg-[#C9A84C] text-[#0A0A0A] font-bold">Browse stays and experiences</Link><Link href="/" className="px-6 py-3 border border-white/40 font-medium">Go to the home page</Link></p>
    </div></main>
  );
}
