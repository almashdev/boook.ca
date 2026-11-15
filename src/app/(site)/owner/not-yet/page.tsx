import Link from 'next/link';
import { signOut } from '@/server/actions/guest';
import { currentGuest } from '@/server/guest';

export default async function NotYet() {
  const g = await currentGuest();
  return (
    <div className="min-h-screen bg-[#F5F3F0] pt-24 pb-16"><div className="container mx-auto px-4 max-w-xl">
      <h1 className="text-3xl font-bold text-[#0A0A0A] mb-3">No owner account for this address</h1>
      <p className="text-gray-700 mb-4">{g ? `You are signed in as ${g.email}, which is not an owner account yet.` : 'You are not signed in.'} Owner accounts are made by our team after a short call about your property.</p>
      <p className="text-gray-700 mb-6">Apply on <Link href="/list-your-property" className="underline">list your property</Link>, or sign in with the email address we made your owner account with.</p>
      <div className="flex flex-wrap gap-2"><Link href="/list-your-property" className="px-4 py-2 bg-[#C9A84C] text-[#0A0A0A] font-bold text-sm">List your property</Link>
        {g && <form action={signOut}><button className="px-4 py-2 border border-[#0A0A0A] bg-white text-sm font-medium">Sign out</button></form>}</div>
    </div></div>
  );
}
