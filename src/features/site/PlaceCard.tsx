import Link from 'next/link';
import { CATEGORY_LABELS, type ListCard } from '@/lib/cards';
import { dollars, unitLabel } from '@/lib/money';
import { Heart } from './Heart';
import { Photo } from './Photo';

/** One place in a list: the marketplace, similar places and the closest matches. `query` carries the chosen dates along. A
 *  card with `url` opens there: a car on CarmaCars.ca, or a local business, which answers the request itself. */
export function PlaceCard({ l, query = '', level: H = 'h2' }: { l: ListCard; query?: string; level?: 'h2' | 'h3' }) {
  const size = [l.bedrooms !== null ? (l.bedrooms === 0 ? 'Studio' : `${l.bedrooms} bedroom${l.bedrooms === 1 ? '' : 's'}`) : '', l.max_guests < 500 ? `up to ${l.max_guests} guests` : ''].filter(Boolean).join(', ');
  const away = l.url && /^https?:/.test(l.url) ? { rel: 'noopener' } : {}, href = l.url ?? `/book/${l.slug}${query}`;
  return (
    <article className="relative border border-gray-200 bg-white flex flex-col group" data-testid="place-card">
      <div className="relative aspect-video overflow-hidden bg-[#F5F3F0]">
        {l.url && l.images[0] ? (
          // eslint-disable-next-line @next/next/no-img-element -- a photo already sized by its own site
          <img src={l.images[0]} referrerPolicy="strict-origin-when-cross-origin" alt={l.title} loading="lazy" width={640} height={360} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
        ) : <Photo src={l.images[0]} alt={l.title} sizes="(max-width: 768px) 100vw, 33vw" className="object-cover group-hover:scale-105 transition-transform duration-300" />}
        <span className="absolute top-3 left-3 flex flex-wrap gap-1 text-xs"><span className="bg-[#0A0A0A] text-white font-medium px-2 py-1">{CATEGORY_LABELS[l.category] ?? l.category}</span>
          {l.is_sample && <span className="bg-[#C9A84C] text-[#0A0A0A] font-semibold px-2 py-1">Sample listing</span>}</span>
        {!l.url && <span className="absolute top-2 right-2"><Heart slug={l.slug} title={l.title} /></span>}
      </div>
      <div className="p-5 flex flex-col flex-1">
        <H className="font-semibold text-[#0A0A0A] mb-1 leading-tight text-base"><Link href={href} {...away} className="hover:underline">{l.title}</Link></H>
        <p className="text-gray-600 text-xs mb-1">{l.location}</p>
        {l.credit && <p className="text-gray-600 text-xs mb-1">{l.credit}</p>}
        {size && <p className="text-gray-600 text-xs mb-2 first-letter:uppercase">{size}</p>}
        <p className="text-sm text-gray-600 mb-4 flex-1 line-clamp-2">{l.description}</p>
        <p className="font-bold text-[#0A0A0A] mb-4">{l.price_cents === null ? 'Ask for the price' : <>{dollars(l.price_cents)} <span className="font-normal text-gray-600 text-sm">/ {unitLabel(l.price_unit)}</span></>}</p>
        <Link href={l.url ?? `${href}#request`} {...away} aria-label={`${l.cta ?? (l.is_sample ? 'Ask about one like' : 'Check dates for')}: ${l.title}`} className="block w-full py-3 bg-[#0A0A0A] text-white text-center text-sm font-medium hover:bg-[#0A0A0A]/85 transition-colors">{l.cta ?? (l.is_sample ? 'Ask about one like this' : 'Check dates')}</Link>
      </div>
    </article>
  );
}
