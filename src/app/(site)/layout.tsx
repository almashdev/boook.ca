import { organization, website } from '@almash/kit/seo';
import { KeepPlace } from '@almash/kit/ui/keep-place';
import { Navbar } from '@/features/site/navbar';
import { Footer } from '@/features/site/footer';
import { WhatsAppButton } from '@/features/site/whatsapp-button';
import { SiteProvider } from '@/features/site/SiteContext';
import { Beacon } from '@/features/site/Beacon';
import { CookieNotice } from '@/features/site/CookieNotice';
import { Lens } from '@/features/site/Lens';
import { Leads } from '@/features/leads/Leads';
import { PrizeGame } from '@/features/site/PrizeGame';
import { ChatBox } from '@/features/site/ChatBox';
import { JsonLd } from '@/features/seo/JsonLd';
import { SITE, SUMMARY } from '@/lib/site-seo';
import { giftsOnSale, settings } from '@/server/public';

export default async function SiteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [s, gifts] = await Promise.all([settings(), giftsOnSale()]);
  return (
    <SiteProvider value={{ contactEmail: s.contact_email, phone: s.phone_e164, whatsapp: s.whatsapp_on === true, replyPromise: s.reply_promise, feeTiers: s.fee_tiers, calculator: s.calculator, cleaningFeeTo: s.owner_cleaning_fee_to, gifts }}>
      <JsonLd nodes={[organization(SITE, { description: SUMMARY, email: s.contact_email, phone: s.phone_e164 ?? undefined }), website(SITE)]} />
      <Leads box={s.phone_box} />
      <Navbar />
      <main>{children}</main>
      <Footer />
      <WhatsAppButton />
      <ChatBox />
      <Beacon />
      <KeepPlace />
      <CookieNotice />
      <Lens />
      {s.game_enabled && <PrizeGame afterSeconds={s.game_trigger_seconds} kinds={s.game_kinds} />}
    </SiteProvider>
  );
}
