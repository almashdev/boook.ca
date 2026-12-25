import { cap } from './engine.ts';
import { BOOOK } from './defs.ts';
import { placeIndex } from './places.ts';

type Group = { title: string; links: Array<{ href: string; label: string }> };
/** The links of each hub page, from the same tables as the pages. */
export const hubGroups = (root: string): Group[] => {
  if (root === 'in') { const idx = placeIndex(); return [{ title: 'Canada', links: idx.all.filter((p) => p.country === 'CA' && p.feature === 'region').map((p) => ({ href: `/in/${p.slug}`, label: `${BOOOK.name} in ${p.name}` })) }, { title: 'Countries', links: idx.all.filter((p) => p.feature === 'country').map((p) => ({ href: `/in/${p.slug}`, label: `${BOOOK.name} in ${p.name}` })) }]; }
  if (root === 'for') return [{ title: 'Use cases', links: BOOOK.useCases.map((u) => ({ href: `/for/${u.slug}`, label: `${BOOOK.name} for ${u.audience}` })) }];
  if (root === 'compare') return BOOOK.compare.map((g) => ({ title: g.name, links: g.items.flatMap((a) => g.items.filter((b) => a.slug < b.slug).map((b) => ({ href: `/compare/${g.slug}/${a.slug}-vs-${b.slug}`, label: `${a.name} vs ${b.name}` }))) }));
  const f = BOOOK.families.find((x) => x.slug === root)!;
  return f.dims.slice(0, 2).map((d, i) => ({ title: i === 0 ? d.label : `${f.dims[0]!.label} and ${d.label.toLowerCase()}`, links: (i === 0 ? d.items.map((it) => ({ href: `/${root}/${it.slug}`, label: cap(f.phrase([it])) })) : f.dims[0]!.items.flatMap((a) => d.items.filter((b) => b.slug.indexOf('any') !== 0).slice(0, 6).map((b) => ({ href: `/${root}/${a.slug}/${b.slug}`, label: cap(f.phrase([a, b])) })))) }));
};
/** The button of a hub: the one its own pages carry (list your place on the owner hubs, ask for a boat on boats). */
export const hubCta = (root: string) => BOOOK.families.find((x) => x.slug === root)?.cta ?? BOOOK.cta;
export const HUBS: Record<string, { h1: string; intro: string; name: string }> = {
  stays: { h1: 'Stays by type, size, length and amenity', name: 'Stays', intro: 'Pick a property type, then a size, a stay length and an amenity. Each page explains the choice and shows it for any place in Canada, with the places BOOOK works in marked clearly.' },
  boats: { h1: 'Boats and jet skis by type, group size and trip', name: 'Boats and jet skis', intro: 'Pick a boat or jet ski type, then a group size, a trip length and an extra. Each page explains the choice and shows it for any place in Canada, with the places BOOOK works in marked clearly.' },
  cars: { h1: 'Car rentals by type, length and extra', name: 'Cars', intro: 'Pick a car type, then a rental length and an extra such as winter tires or delivery. Each page explains the choice and shows it for any place in Canada.' },
  'car-models': { h1: 'Car rentals by make and model', name: 'Car models', intro: 'Pick a make and model, then a rental length and an extra. Each page describes the car and shows it for any place in Canada.' },
  chauffeur: { h1: 'Chauffeur service by trip, vehicle and extra', name: 'Chauffeur service', intro: 'Pick a service such as an airport transfer or a wedding car, then a vehicle, a booking length and an extra. Each page shows it for any place in Canada.' },
  tickets: { h1: 'Tickets by event, group and date', name: 'Tickets', intro: 'Pick an event type, then a group size and a date. Each page explains the choice and shows it for any place in Canada.' },
  host: { h1: 'List your property, boat or car', name: 'List with us', intro: 'Own a property, a boat, a car or an entertainment business? Pick what you own, then a topic: earnings, how to list, rules, insurance, pricing or management. Each page explains the topic and shows it for any place in Canada and for states and provinces worldwide.' },
  manage: { h1: 'For property owners', name: 'For owners', intro: 'What property management and listing help mean for each kind of home, and where BOOOK works for owners.' },
  compare: { h1: 'Comparisons', name: 'Compare', intro: 'Side-by-side pages for the choices guests and owners weigh: stay options, furnished or not, property types, boat types, car types, car models and event types.' },
  for: { h1: 'BOOOK by use case', name: 'Use cases', intro: 'Corporate stays, relocation, insurance stays, families, film crews and renovations: what to plan for each one, for stays, boats, cars, chauffeur service and tickets.' },
  in: { h1: 'BOOOK by place', name: 'Places', intro: 'BOOOK works across Toronto and the Greater Toronto Area today. Every Canadian city and neighbourhood has a page, and places we do not serve yet are marked coming soon.' }
};
