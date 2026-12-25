'use client';
import { LeadsSetup } from '@almash/kit/leads/capture';
import { COOKIE_CHOICE_KEY } from '@/features/site/CookieNotice';
import { boxRules, type PhoneBoxRules } from './words';

/** Kit leads for every public page (REQ-123). A visitor who chose only what is needed keeps an unsent form to themselves. */
const allowed = () => { try { return localStorage.getItem(COOKIE_CHOICE_KEY) !== 'essential'; } catch { return true; } };
export const Leads = ({ box }: { box: PhoneBoxRules }) => <LeadsSetup brand="BOOOK" rules={boxRules(box)} signIn="/account/sign-in" allowed={allowed} />;
