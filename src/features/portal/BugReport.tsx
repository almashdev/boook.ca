'use client';

import '@almash/kit/bug-report/bug-report.css';
import { BugReportButton } from '@almash/kit/bug-report/button';
import { queueOf } from '@/features/uploads/queue';

// "Report a bug" in the staff header (0081, kit bug-report): a picture of the page, what happened, how bad, the last browser errors and up
// to six pictures go to the Admins. The pictures go out behind the person (kit uploads, the tray of the staff and Admin layouts). The kit copies the button above any open pop-up and shows it as a left-edge tab on a phone.
// The kit sizes its picture only inside its own button classes: portal.css (.pn__tool) sizes it here.
const BTN = 'pn__tool pn__tool--icon';
export function BugReport() {
  return <BugReportButton uploads={queueOf('staff')} portal="staff" mineHref="/staff/bug-reports" buttonClass={BTN} primaryClass="btn btn--primary rounded-none! px-4 py-2 bg-[var(--black)] text-[var(--white)] text-sm font-medium" />;
}
