import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = '@zingo/whats_new_last_seen_version';

/** The last version whose news the app showed, or that it was installed at; '' before either. */
export async function readWhatsNewSeen(): Promise<string> {
  return (await AsyncStorage.getItem(KEY)) ?? '';
}

/** Records `version` as the last one whose news need no showing. */
export async function writeWhatsNewSeen(version: string): Promise<void> {
  await AsyncStorage.setItem(KEY, version);
}
