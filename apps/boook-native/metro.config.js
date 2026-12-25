/* eslint-disable @typescript-eslint/no-require-imports -- Metro reads this file as CommonJS */
// The app shares the list of what BOOOK offers with the site (src/lib/offer.ts at the top of the repo): the bundler only sees
// files outside this folder when they are named here.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.watchFolders = [...config.watchFolders, path.resolve(__dirname, '../../src/lib')];
module.exports = config;
