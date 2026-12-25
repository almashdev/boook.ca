const g = async () => ({ granted: false, canAskAgain: true });
export const setNotificationHandler = () => {}; export const getPermissionsAsync = g; export const requestPermissionsAsync = async () => ({ granted: true });
export const addNotificationResponseReceivedListener = () => ({ remove() {} }); export const getLastNotificationResponseAsync = async () => null; export const setBadgeCountAsync = async () => true;
export const setNotificationChannelAsync = async () => null; export const AndroidImportance = { DEFAULT: 3, HIGH: 4 };
export const getLastNotificationResponse = () => null; export const clearLastNotificationResponse = () => {}; export const scheduleNotificationAsync = async () => '';
