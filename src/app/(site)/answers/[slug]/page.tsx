import '@almash/kit/answers/answers.css';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import { answerBySlug, answerNodes, answerPath } from '@almash/kit/answers';
import { AnswerBody } from '@almash/kit/answers/view';
import { meta } from '@/features/seo/meta';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { SITE } from '@/lib/site-seo';
import { answers } from '@/server/answers';

export const dynamic = 'force-dynamic';
type P = { params: Promise<{ slug: string }> };
const read = cache(answers);

export async function generateMetadata({ params }: P) {
  const a = answerBySlug(await read(), (await params).slug) ?? notFound();
  return meta({ title: a.title, description: a.description, path: answerPath(a) });
}

export default async function Answer({ params }: P) {
  const all = await read(), a = answerBySlug(all, (await params).slug) ?? notFound();
  return <ContentPage title={a.question} path={answerPath(a)} parent={['Answers', '/answers']} nodes={answerNodes(SITE, a).slice(1)}><AnswerBody page={a} all={all} button="inline-block px-6 py-3 bg-[#0A0A0A] text-white! no-underline! font-medium" /></ContentPage>;
}
