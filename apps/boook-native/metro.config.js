/* eslint-disable @typescript-eslint/no-require-imports -- Metro reads this file as CommonJS */
// The app shares the list of what BOOOK offers with the site (src/lib/offer.ts at the top of the repo) and the staff menu (src/features/portal/nav.ts, with its rules in src/server/mobile/staff/access.ts) and the words of the phone box (src/features/leads/words.ts) and the prize games' order and words (src/features/games) and the words of the stop links (src/features/site/stop-words.ts): the bundler only sees
// files outside this folder when they are named here.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.watchFolders = [...config.watchFolders, ...['../../src/lib', '../../src/features/portal', '../../src/features/leads', '../../src/features/games', '../../src/features/site', '../../src/server/mobile/staff'].map((d) => path.resolve(__dirname, d))];
// and their own packages come from the app's folder, never from the site's
config.resolver.nodeModulesPaths = [path.resolve(__dirname, 'node_modules')];
module.exports = config;
