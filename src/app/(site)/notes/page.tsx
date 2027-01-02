import '@almash/kit/blog/blog.css';
import Link from 'next/link';
import { BlogIndex } from '@almash/kit/blog/pages';
import { breadcrumbs } from '@almash/kit/seo';
import { JsonLd } from '@/features/seo/JsonLd';
import { pageMeta } from '@almash/kit/src/seo/meta.ts';
import { NOTES } from '@/features/notes/config';
import { SITE } from '@/lib/site-seo';
import { publishedNotes } from '@/server/notes';
import { KindBar } from '@/features/site/KindBar';

// REQ-085: the quiet blog. No menu item; one small footer link; its posts are in the sitemap.
export const dynamic = 'force-dynamic';
export const generateMetadata = () => pageMeta(SITE, { title: 'Notes from Boook: how stays and hosting work', rawTitle: true, description: 'How Boook works, written by the people who run it: the steps, the rules and the small details behind every stay.', path: NOTES.basePath });
export default async function Notes() {
  const posts = await publishedNotes();
  return (
    <div className="min-h-dvh bg-white pt-24">
      {/* the kit's list with no posts is a heading and nothing else */}
      {posts.length > 0 ? <BlogIndex cfg={NOTES} posts={posts} seo={SITE} /> : (
        <div className="container mx-auto px-6 max-w-3xl py-10"><JsonLd nodes={[breadcrumbs(SITE, [['Home', '/'], ['Notes']], NOTES.basePath)]} /><h1 className="text-3xl md:text-4xl font-bold text-[#0A0A0A] mb-4">Notes from BOOOK</h1>
          <p className="text-lg text-gray-700 mb-6">The first note is on its way. Until then, the guides explain how a stay and hosting work.</p>
          <p className="flex flex-wrap gap-3"><Link href="/guides" className="px-6 py-3 bg-[#0A0A0A] text-white font-medium">Read the guides</Link><Link href="/faq" className="px-6 py-3 border border-[#0A0A0A] font-medium">Common questions</Link></p></div>)}
      <div className="container mx-auto px-6 max-w-3xl"><KindBar className="py-8" /></div>
    </div>);
}
