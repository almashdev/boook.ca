import '@almash/kit/blog/blog.css';
import { BlogIndex } from '@almash/kit/blog/pages';
import { pageMeta } from '@almash/kit/src/seo/meta.ts';
import { NOTES } from '@/features/notes/config';
import { SITE } from '@/lib/site-seo';
import { publishedNotes } from '@/server/notes';

// REQ-085: the quiet blog. No menu item; one small footer link; its posts are in the sitemap.
export const dynamic = 'force-dynamic';
export const generateMetadata = () => pageMeta(SITE, { title: 'Notes from Boook: how stays and hosting work', rawTitle: true, description: 'How Boook works, written by the people who run it: the steps, the rules and the small details behind every stay.', path: NOTES.basePath });
export default async function Notes() {
  return <div className="pt-24"><BlogIndex cfg={NOTES} posts={await publishedNotes()} seo={SITE} /></div>;
}
