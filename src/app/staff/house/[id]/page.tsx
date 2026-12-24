import { notFound, redirect } from 'next/navigation';
import { btn, Card, Flash, Head, input } from '@/features/portal/ui';
import { GuideForm, type GuideView } from '@/features/site/HouseGuide';
import { DbRefusal } from '@/lib/db/repo';
import { houseGuideSave } from '@/server/actions/staff';
import { door, requireStaff } from '@/server/session';

// The house guide of one property, for Operations and Guest support (the owner writes it too).
export default async function StaffHouseGuide({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const staff = await requireStaff(`/staff/house/${id}`);
  if (!['admin', 'operations', 'guest_support'].includes(staff.role)) redirect('/staff');
  const g = await door<GuideView>(staff, 'staff_read', 'house_guide', { listing_id: id }).catch((e) => { if (e instanceof DbRefusal) notFound(); throw e; });
  return (<><Head title="House guide" lead={`${g.listing}. The guest sees it only while their check-in details are open.`} /><Flash sp={await searchParams} />
    <Card title="What guests need to know"><GuideForm g={g} action={houseGuideSave} back={`/staff/house/${id}`} field={input} button={btn} /></Card></>);
}
