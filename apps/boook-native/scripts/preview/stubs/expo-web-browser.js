export const openBrowserAsync = async (u) => { (window.__opened ??= []).push(u); return { type: 'opened' }; };
export const WebBrowserResultType = { CANCEL: 'cancel', DISMISS: 'dismiss', OPENED: 'opened' };
export const openAuthSessionAsync = async (u) => { (window.__opened ??= []).push(u); return { type: 'cancel' }; };
export const maybeCompleteAuthSession = () => ({ type: 'failed' });
