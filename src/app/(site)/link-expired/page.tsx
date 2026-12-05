import Link from 'next/link';
import { ContentPage } from '@/features/site/pages/ContentPage';

export const metadata = { title: 'This link has expired', robots: { index: false, follow: false } };
// Where an out-of-date sign-in, offer or agreement link lands: what happened and the one next step.
export default function Page() {
  return (
    <ContentPage path="/link-expired" title="This link has expired" lead="Links to your stay stop working after a while, to keep your account safe.">
      <p>Nothing is lost. Ask for a new sign-in link and your stays, offers and agreements are all there.</p>
      <p><Link href="/account/sign-in">Get a new sign-in link</Link>. If an offer ran out, <Link href="/contact">contact the team</Link> and we will send a fresh one.</p>
    </ContentPage>
  );
}
