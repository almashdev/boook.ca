import Link from 'next/link';
import { FIVE, bookHref } from '@/lib/offer';

/** The five things Boook is for, in the body of every page a search engine is offered (src/lib/offer-bar.test.ts). Each opens the one list. */
export const KindBar = ({ className = 'mb-10' }: { className?: string }) => (
  <nav aria-label="What you can book" data-testid="kind-bar" className={className}>
    <ul className="flex flex-wrap gap-2">{FIVE.map((k) => <li key={k.type}><Link href={bookHref(k.type)} className="inline-flex items-center min-h-11 px-4 border border-gray-300 bg-white text-sm font-medium text-[#0A0A0A] hover:border-[#0A0A0A]">{k.label}</Link></li>)}</ul>
  </nav>
);
