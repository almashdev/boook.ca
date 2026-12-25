export const cacheDirectory = 'file:///cache/'; export const documentDirectory = 'file:///docs/'; export const EncodingType = { Base64: 'base64', UTF8: 'utf8' };
export const writeAsStringAsync = async (u, d) => { (window.__files ??= []).push([u, d.length]); }; export const downloadAsync = async (_u, to) => ({ status: 200, uri: to });
