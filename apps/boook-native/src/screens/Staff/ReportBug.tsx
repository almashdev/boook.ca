import { Platform } from 'react-native';
import { BugReport } from '@almash/kit/native-app/BugReport';
import { H1, P, Screen } from '../../ui';
import { BUILD, sendBug } from '../../api-staff';
import { bugUploads } from '../../uploads';

/** Report a problem: the website's form, with up to six pictures that go out in the background (src/uploads.ts). `page`: the screen it is about. */
export function ReportBug({ page, open }: { page: string; open: (path: string) => void }) {
  return (
    <Screen>
      <H1>Report a problem</H1>
      <P quiet>Say what you did, what you expected and what happened. An Admin gets a to-do with your report.</P>
      <BugReport portal="staff" page={page} send={sendBug} uploads={bugUploads} context={{ app: BUILD, system: `${Platform.OS} ${String(Platform.Version)}` }} onMine={() => open('/staff/bug-reports')} mineHref="/staff/bug-reports" />
    </Screen>
  );
}
