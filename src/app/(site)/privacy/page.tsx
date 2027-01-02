import Link from 'next/link';
import { ContentPage } from '@/features/site/pages/ContentPage';
import { meta } from '@/features/seo/meta';
import { settings } from '@/server/public';

export const dynamic = 'force-dynamic';
export const metadata = meta({ title: 'Privacy Policy for BOOOK', path: '/privacy', description: 'What BOOOK collects when you use boook.ca or send a request, how it is used and kept, and how to ask for a copy or have it removed.' });

export default async function Page() {
  const s = await settings();
  return (
    <ContentPage path="/privacy" title="Privacy policy" lead="Last updated January 2, 2027. How BOOOK collects, uses and protects personal information, under Canada&rsquo;s Personal Information Protection and Electronic Documents Act (PIPEDA).">
      <h2>What we collect</h2>
      <ul>
        <li>What you give us: your name, email, phone, the dates and guests of a request, messages, and for owners the details of the property or vehicle.</li>
        <li>Photo ID for a stay, so we know who is staying. It is seen only by the team members who approve it and deleted after the stay, unless a charge is still open.</li>
        <li>Payments: your card is handled by our payment processor; we receive a confirmation, the card brand and its last four digits, never the full number.</li>
        <li>A form you start and do not send: the name, email or phone you typed, so our team can help you finish. Nothing else you type is kept until you send it. We email you about it once at most. It is not kept when you choose only what is needed in the cookie notice or your browser sends Global Privacy Control. We delete it after {s.lead_keep_days} days; the note our team makes to contact you is kept like any other enquiry, until you ask us to delete it.</li>
        <li>A place or a business page you read for a while, when we already have your contact: our team may follow up. A business is told that somebody looked, never who. The website does not do this when you choose only what is needed in the cookie notice or your browser sends Global Privacy Control.</li>
        <li>Your mobile number, when you give it to see more photos of a place. We call or text about what you looked at. Offers by text come only if you tick the box, and you can reply STOP at any time.</li>
        <li>How you use the site: the pages you view and the forms you start, measured by our own analytics on our own server. We use no advertising trackers.</li>
        <li>The area a visit comes from: about a town, worked out from the network connection, so our team can see on a map where visits come from. We keep it for 8 days, never the network address.</li>
        <li>If you accept all cookies: where you click and how far you scroll on our public pages, and for some visits a copy of the page that hides anything you type, emails and phone numbers. Our team uses it to fix pages that confuse people and may view the page you have open to help you. Account, booking, payment, sign-in and form pages are never recorded. While you are signed in, we keep only your clicks and scrolling on public pages: no copy of the page, and nobody views it live. It is deleted after {s.lens_keep_days} days.</li>
      </ul>
      <h2>Why we use it</h2>
      <p>To answer your request, send offers, book and run your stay, hold and release the deposit, give access to the place, pay owners, prevent fraud and improve the site. We keep what tax and accounting law requires and delete the rest when it is no longer needed.</p>
      <h2>Emails and texts</h2>
      <p>Messages about your request or booking are always sent. News and offers are sent only when Canada&rsquo;s Anti-Spam Legislation (CASL) allows it, and every one has a one-click unsubscribe link.</p>
      <h2>Who we share it with</h2>
      <p>Only those who help us run BOOOK, each bound to protect it: our payment processor, our email and text providers, our hosting, the AI services that read chat messages, and for your stay the cleaners and the owner of the place, who see only what the stay needs. We do not sell personal information.</p>
      <h2>Voice in the app</h2>
      <p>When you press &ldquo;Speak instead of typing&rdquo; or &ldquo;Fill by voice&rdquo;, the recording goes through our server to Cloudflare, whose speech service turns it into words. We do not keep the recording.</p>
      <h2>AI in the chat</h2>
      <p>What you write in a chat is read by AI services run by Cloudflare and Anthropic to write answers. In the phone app you are asked before your first words reach them. Choose &ldquo;Talk to a person&rdquo; to write to our team instead.</p>
      <h2>The phone app</h2>
      <p>When you turn phone alerts on, we keep the alert token your phone gives the app and send alerts through Google Firebase. When the app hits an error, it sends our own server the screen and the error words, with ids taken out.</p>
      <h2>Cookies</h2>
      <p>We use cookies to keep you signed in and remember your choices, a first-party cookie to count visits, and, once you write in the chat box, a cookie that keeps your conversation together for 30 days. Chat messages are kept so our team can answer them; if you leave an email address we send the answer and a copy of the chat there. You can choose in the cookie notice and clear cookies in your browser at any time.</p>
      <h2>Your choices</h2>
      <p>You can ask to see, correct or delete the personal information we hold about you, or withdraw consent, by writing to <a href={`mailto:${s.contact_email}`}>{s.contact_email}</a> or through the <Link href="/contact">contact page</Link>. We reply within 30 days. You can also contact the Office of the Privacy Commissioner of Canada.</p>
      <h2>Security</h2>
      <p>Information is sent over encrypted connections and kept on access-controlled servers. Team members see only what their role needs, and every sensitive change is logged.</p>
    </ContentPage>
  );
}
