const k = (x) => `secure:${x}`;
export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 1;
export const getItemAsync = async (x) => localStorage.getItem(k(x));
export const setItemAsync = async (x, v) => { if (!/^[\w.-]+$/.test(x)) throw new Error(`SecureStore key ${x} is not allowed`); if (typeof v !== 'string') throw new Error('SecureStore takes strings only'); localStorage.setItem(k(x), v); };
export const deleteItemAsync = async (x) => { localStorage.removeItem(k(x)); };
