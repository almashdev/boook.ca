import { Accessibility, ArrowUpDown, Baby, CarFront, Check, CookingPot, DoorOpen, Dumbbell, Flame, FlameKindling, Laptop, Mountain, PawPrint, Plug, ShieldCheck, Snowflake, Thermometer, Tv, WashingMachine, Waves, Wifi, type LucideIcon } from 'lucide-react';
import { amenities, type AmenityIcon } from '@/lib/amenities';

const ICONS: Record<AmenityIcon, LucideIcon> = { wifi: Wifi, car: CarFront, desk: Laptop, gym: Dumbbell, pool: Waves, kitchen: CookingPot, washer: WashingMachine, snow: Snowflake, heat: Thermometer, tv: Tv, pet: PawPrint, elevator: ArrowUpDown,
  balcony: DoorOpen, view: Mountain, fire: Flame, grill: FlameKindling, crib: Baby, access: Accessibility, plug: Plug, shield: ShieldCheck, water: Waves, check: Check };
export function AmenityList({ codes }: { codes: string[] }) {
  return <ul className="grid grid-cols-1 min-[420px]:grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-3 mb-8" data-testid="amenities">{amenities(codes).map((a) => { const I = ICONS[a.icon]; return <li key={a.label} className="flex items-center gap-3"><I className="w-5 h-5 shrink-0 text-[#7A5F14]" aria-hidden="true" />{a.label}</li>; })}</ul>;
}
