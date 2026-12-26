import Constants from 'expo-constants';
import { startSaved } from '@almash/kit/native-app/saved-files';
import { KEEP, STRIP } from './kept';
import { netFetch } from './net';

const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; build?: number };
export const API_BASE = extra.apiBase ?? 'https://boook.ca/api/m/v1';
export const BUILD = extra.build ?? 1;
/** What was opened before opens with no signal, for the person who opened it. `forget` on every sign-out. */
const saved = startSaved({ base: API_BASE, keep: KEEP, strip: STRIP, version: Constants.expoConfig?.version ?? 'dev' });
export const forget = saved.forget;
/** The fetch of every client of the app. */
export const appFetch = saved.wrap(netFetch) as never;
