import Constants from 'expo-constants';
import { useLinkTo } from '@react-navigation/native';
import { createClient } from '@almash/kit/native-app/api-core';
import { createFlowsApi } from '../../api-flows';
import { getToken } from '../../session';
import { prove } from '../../attest';
import { native } from '../../attest-native';

// The flows API on the same base, build header and keychain token as the rest of the app.
const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; build?: number };
const client = createClient(extra.apiBase ?? 'https://boook.ca/api/m/v1', extra.build ?? 1, 'x-boook-build', getToken);
export const flows = createFlowsApi(client, () => prove(client, native));
/** Opens a path of the site inside the app (any slice's screen, by the deep link config). */
export const useGo = () => { const link = useLinkTo(); return (path: string) => link(path as never); };
