// A made photo (a drawn picture, never a person or a real place), as the camera or the library would hand one over.
async function photo(i) {
  const c = document.createElement('canvas'); c.width = 1600; c.height = 1200; const x = c.getContext('2d');
  x.fillStyle = ['#C9A84C', '#7A9E8B', '#8A7F70'][i % 3]; x.fillRect(0, 0, 1600, 1200); x.fillStyle = '#F5F3F0'; x.fillRect(200, 300, 700, 700); x.fillStyle = '#2A2A2A'; x.fillRect(1000, 500 + i * 20, 400, 500);
  return { uri: c.toDataURL('image/jpeg', 0.8), fileName: `photo-${i + 1}.jpg`, mimeType: 'image/jpeg', width: 1600, height: 1200 };
}
export const requestCameraPermissionsAsync = async () => ({ granted: true });
export const requestMediaLibraryPermissionsAsync = async () => ({ granted: true });
export const launchCameraAsync = async () => ({ canceled: false, assets: [await photo(0)] });
export const launchImageLibraryAsync = async (o = {}) => ({ canceled: false, assets: o.allowsMultipleSelection ? [await photo(0), await photo(1)] : [await photo(1)] });
export const MediaTypeOptions = { Images: 'Images' };
export const UIImagePickerPreferredAssetRepresentationMode = { Automatic: 'automatic', Compatible: 'compatible', Current: 'current' };
