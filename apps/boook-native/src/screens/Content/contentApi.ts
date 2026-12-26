import { createContentApi } from '../../api-content';
import { API_BASE, appFetch, BUILD } from '../../kept-net';
import { getToken } from '../../session';

export const contentApi = createContentApi(API_BASE, BUILD, getToken, appFetch);
