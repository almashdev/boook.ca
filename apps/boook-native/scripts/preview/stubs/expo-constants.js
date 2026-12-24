import app from '../../../app.json';
const extra = { ...app.expo.extra, apiBase: `${window.location.origin}/api/m/v1` };
export default { expoConfig: { ...app.expo, extra }, statusBarHeight: 0 };
