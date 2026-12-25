// Turns a throwaway checkout into the Simulator build of the look (.github/workflows/simulator-look.yml): the app talks to the
// demo stack on the same Mac and signs its made-up people in. No phone build does either: it runs on the CI Mac only.
import { copyFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

if (!process.env.CI) { console.error('This changes the app in place. It is for the CI Mac only.'); process.exit(1); }
const change = (f, edit) => { const j = JSON.parse(readFileSync(f, 'utf8')); edit(j); writeFileSync(f, JSON.stringify(j, null, 2)); };
copyFileSync('scripts/sim/index.tsx', 'index.tsx'); rmSync('index.ts');
change('package.json', (p) => { p.main = 'index.tsx'; });
change('app.json', ({ expo }) => {
  expo.extra.apiBase = 'http://127.0.0.1:3271/api/m/v1';
  expo.ios.infoPlist.NSAppTransportSecurity = { NSAllowsLocalNetworking: true };
  delete expo.ios.associatedDomains; // a Simulator has no business with the live site's links
});
