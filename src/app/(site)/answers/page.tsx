import '@almash/kit/answers/answers.css';
import { AnswerList } from '@almash/kit/answers/view';
import { meta } from '@/features/seo/meta';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { answers } from '@/server/answers';

export const dynamic = 'force-dynamic';
export const metadata = meta({ title: 'Boats, Stays and Chauffeurs: Answers', path: '/answers', description: 'Where to rent a boat or a jet ski, book a small stay or a chauffeur in Toronto, what it costs, who may drive, and where to list your own.' });

export default async function Answers() {
  return <ContentPage path="/answers" title="Answers before you book" lead="What people ask about boats, jet skis, small stays and chauffeurs, with the figures of today."><AnswerList all={await answers()} /></ContentPage>;
}
