// SDK 54: the old functions live in expo-file-system/legacy; calling them here throws on a phone, so it throws here too.
const gone = (n) => () => { throw new Error(`${n} is only in expo-file-system/legacy`); };
export const writeAsStringAsync = gone('writeAsStringAsync'), readAsStringAsync = gone('readAsStringAsync'), downloadAsync = gone('downloadAsync'), getInfoAsync = gone('getInfoAsync');
