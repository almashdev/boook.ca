// Guide me in BOOOK (0051; kit guide-me, as the Almash site has it): one step file a workflow (flows/*.json). The steps
// name data-guide="..." elements on the live screens; flows.test.ts checks every name is there. docs/guide-me-coverage.md
// lists the coverage.
import type { Flow } from '@almash/kit/guide-me';
import sendOffer from './flows/bk-send-offer.json';
import turnover from './flows/bk-turnover.json';
import reportProblem from './flows/bk-report-problem.json';
import guestStay from './flows/bk-guest-stay.json';

export const FLOWS: Flow[] = [sendOffer, turnover, reportProblem, guestStay] as Flow[];
