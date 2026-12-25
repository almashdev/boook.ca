import { SERVICES } from '@/lib/cross-sell';

/** The three choices behind a property's QR code. Each opens /go/<service>, which counts the click against the property: a plain link, because a Link reads its page ahead and would count people who never clicked. */
export function CrossSell({ slug }: { slug: string | null }) {
  return (
    <ul className="grid sm:grid-cols-2 gap-4" data-testid="cross-sell">
      {SERVICES.map((s) => (
        <li key={s.id}>
          <a href={`/go/${s.id}${slug ? `?p=${slug}` : ''}`} className="block h-full border border-gray-200 bg-white p-5 hover:border-[#C9A84C]">
            <span className="block text-lg font-bold text-[#0A0A0A] mb-1">{s.title}</span>
            <span className="block text-gray-700">{s.line}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
