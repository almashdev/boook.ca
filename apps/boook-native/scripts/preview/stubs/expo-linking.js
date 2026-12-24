import { Linking } from './react-native.js';
export const createURL = (p) => `boook://${String(p).replace(/^\//, '')}`;
export const { openURL, canOpenURL, getInitialURL, addEventListener, openSettings } = Linking;
export const parse = (u) => { const x = new URL(u); return { scheme: x.protocol, hostname: x.hostname, path: x.pathname.slice(1), queryParams: Object.fromEntries(x.searchParams) }; };
export const useURL = () => null;
