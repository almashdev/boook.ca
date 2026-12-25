import Constants from 'expo-constants';
import { createContentApi } from '../../api-content';
import { netFetch } from '../../net';
import { getToken } from '../../session';

const extra = (Constants.expoConfig?.extra ?? {}) as { apiBase?: string; build?: number };
export const contentApi = createContentApi(extra.apiBase ?? 'https://boook.ca/api/m/v1', extra.build ?? 1, getToken, netFetch as never);
