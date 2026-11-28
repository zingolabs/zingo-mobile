import AsyncStorage from '@react-native-async-storage/async-storage';

export type TourKind = 'initial' | 'transparent';

const KEYS: Record<TourKind, string> = {
  initial: '@zingo/tour_initial_seen_v1',
  transparent: '@zingo/tour_transparent_seen_v1',
};

/** Whether the app already showed this tour on this install. */
export async function readTourSeen(tour: TourKind): Promise<boolean> {
  return (await AsyncStorage.getItem(KEYS[tour])) === 'true';
}

/** Records that the app showed this tour on this install. */
export async function writeTourSeen(tour: TourKind): Promise<void> {
  await AsyncStorage.setItem(KEYS[tour], 'true');
}
