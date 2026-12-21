/** A picked photo, in the form each platform can upload. */
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

export const photoBody = async (uri: string) =>
  Platform.OS === 'web' ? (await fetch(uri)).blob() : new File(uri);
