import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';

export type FigureDisplayMode = 'card' | 'list';

// Change this to 'list' when the new list UI becomes the default.
export const DEFAULT_FIGURE_DISPLAY: FigureDisplayMode = 'card';

export function resolveFigureDisplay(value: unknown): FigureDisplayMode {
  if (value === 'card' || value === 'list') {
    return value;
  }
  return DEFAULT_FIGURE_DISPLAY;
}

export async function getFigureDisplayPreference(userId: string): Promise<FigureDisplayMode> {
  if (!userId) return DEFAULT_FIGURE_DISPLAY;

  const userRef = doc(db, 'users', userId);
  const userSnap = await getDoc(userRef);
  if (!userSnap.exists()) {
    return DEFAULT_FIGURE_DISPLAY;
  }

  return resolveFigureDisplay(userSnap.data()?.figureDisplay);
}

export async function saveFigureDisplayPreference(
  userId: string,
  mode: FigureDisplayMode
): Promise<void> {
  if (!userId) {
    throw new Error('User ID is required to save preferences.');
  }

  const userRef = doc(db, 'users', userId);
  await setDoc(
    userRef,
    {
      figureDisplay: mode,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}
