// Writes the addresses that open the app on Android into app.json, from parity.json (src/nav/android-links.ts has the why).
import { readFileSync, writeFileSync } from 'node:fs';
import { androidLinks } from '../src/nav/android-links.ts';
const at = (f) => new URL(`../${f}`, import.meta.url), app = JSON.parse(readFileSync(at('app.json'), 'utf8'));
app.expo.android.intentFilters = [{ action: 'VIEW', autoVerify: true, data: androidLinks(Object.entries(JSON.parse(readFileSync(at('parity.json'), 'utf8'))).filter(([, screen]) => !screen.startsWith('none')).map(([path]) => path)), category: ['BROWSABLE', 'DEFAULT'] }];
writeFileSync(at('app.json'), `${JSON.stringify(app, null, 2)}\n`);
