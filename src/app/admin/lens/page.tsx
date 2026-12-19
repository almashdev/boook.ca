import '@almash/kit/lens/lens.css';
import { LensPanel } from '@almash/kit/lens';
import { Card, Head } from '@/features/portal/ui';
import { requireAdmin } from '@/server/session';

// Admin > Lens (REQ-103, kit 0.41.0): where people click and get stuck on the public pages, replays, heat maps, visits from AI
// answer engines, and a Watch page on a live visitor. Only visitors who accepted analytics; nothing typed is kept.
export const metadata = { title: 'Lens', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function LensPage() {
  await requireAdmin('/admin/lens');
  return (<>
    <Head title="Lens" lead="Where people click, where they get stuck and how far they read on the public pages. Watch a live visitor's page." />
    <Card title="Lens"><LensPanel admin /></Card>
  </>);
}
