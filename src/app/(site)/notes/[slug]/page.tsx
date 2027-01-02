import '@almash/kit/blog/blog.css';
import { notFound } from 'next/navigation';
import { BlogPostView, postMeta } from '@almash/kit/blog/pages';
import { NOTES } from '@/features/notes/config';
import { SITE } from '@/lib/site-seo';
import { publishedNote } from '@/server/notes';
import { KindBar } from '@/features/site/KindBar';

export const dynamic = 'force-dynamic';
interface Props { params: Promise<{ slug: string }> }
export async function generateMetadata({ params }: Props) {
  const p = await publishedNote((await params).slug);
  return p ? postMeta(SITE, NOTES, p) : { title: 'Not found', robots: { index: false } };
}
export default async function Note({ params }: Props) {
  const p = await publishedNote((await params).slug);
  if (!p) notFound();
  return <div className="pt-24"><BlogPostView seo={SITE} cfg={NOTES} post={p} /><div className="container mx-auto px-6 max-w-3xl"><KindBar className="py-8" /></div></div>;
}
