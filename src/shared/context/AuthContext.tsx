import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  User,
  signInWithPopup,
  signOut,
  updateProfile,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
} from 'firebase/auth';
import { auth, googleProvider, db } from '../services/firebase';
import { doc, getDoc, setDoc, addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { generateSalt, hashPassword, verifyPassword } from '../utils/crypto';
import {
  DEFAULT_FIGURE_DISPLAY,
  FigureDisplayMode,
  getFigureDisplayPreference,
  resolveFigureDisplay,
  saveFigureDisplayPreference,
} from '../services/userPreferences';

const INTERNAL_EMAIL_DOMAIN = '@kuradex.internal';

export interface AppUser {
  uid: string;
  displayName: string | null;
  photoURL: string | null;
  email: string | null;
  emailVerified?: boolean;
  username?: string;
  isCustomAuth?: boolean;
  cloudFirestoreVerified?: boolean;
  figureDisplay?: FigureDisplayMode | null;
}

interface AuthContextType {
  user: User | AppUser | null;
  loading: boolean;
  isAdmin: boolean;
  figureDisplay: FigureDisplayMode;
  getFigureDisplay: () => Promise<FigureDisplayMode>;
  setFigureDisplay: (mode: FigureDisplayMode) => Promise<void>;
  login: () => Promise<void>;
  loginWithCredentials: (username: string, password: string) => Promise<void>;
  registerWithCredentials: (username: string, password: string, displayName: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUserProfile: (data: { displayName?: string; photoURL?: string }) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function isPermissionError(err: any): boolean {
  const code = err?.code || '';
  const msg = (err?.message || '').toLowerCase();
  return code === 'permission-denied' || msg.includes('missing or insufficient permissions') || msg.includes('permission');
}

function isInternalEmail(email?: string | null): boolean {
  return Boolean(email && email.toLowerCase().endsWith(INTERNAL_EMAIL_DOMAIN));
}

function extractUsernameFromInternalEmail(email: string): string {
  return email.slice(0, -INTERNAL_EMAIL_DOMAIN.length).toLowerCase();
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | AppUser | null>(null);
  const [rawFigureDisplay, setRawFigureDisplay] = useState<FigureDisplayMode | null>(null);
  const [loading, setLoading] = useState(true);
  const pendingCustomProfileRef = useRef<{ username: string; displayName?: string } | null>(null);

  useEffect(() => {
    let customUserLoaded = false;
    const savedCustomUser = localStorage.getItem('kuradex_custom_auth');
    if (savedCustomUser) {
      try {
        const parsed = JSON.parse(savedCustomUser);
        if (parsed?.uid) {
          setUser(parsed);
          setRawFigureDisplay(parsed.figureDisplay === 'card' || parsed.figureDisplay === 'list' ? parsed.figureDisplay : null);
          customUserLoaded = true;
          setLoading(false);
        }
      } catch (err) {
        console.error('Failed to parse cached custom user:', err);
        localStorage.removeItem('kuradex_custom_auth');
      }
    }

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        if (firebaseUser.isAnonymous) {
          const cached = localStorage.getItem('kuradex_custom_auth');
          if (cached) {
            try {
              const parsed = JSON.parse(cached);
              const customUser: AppUser = {
                ...parsed,
                // Never overwrite an account's persistent userId with an ephemeral anonymous UID
                uid: parsed.uid || firebaseUser.uid,
              };
              localStorage.setItem('kuradex_custom_auth', JSON.stringify(customUser));
              setUser(customUser);
              setLoading(false);
              return;
            } catch {
              // ignore
            }
          }
        }

        // Handle custom username/password accounts authenticated via Firebase Auth
        if (isInternalEmail(firebaseUser.email)) {
          const pending = pendingCustomProfileRef.current;
          const username = pending?.username || extractUsernameFromInternalEmail(firebaseUser.email!);
          let resolvedDisplayName = pending?.displayName || firebaseUser.displayName || username;
          let resolvedPhotoURL = firebaseUser.photoURL || null;
          let resolvedFigureDisplay: FigureDisplayMode | null = null;

          try {
            const userRef = doc(db, 'users', firebaseUser.uid);
            const userDoc = await getDoc(userRef);

            if (!userDoc.exists()) {
              await setDoc(userRef, {
                userId: firebaseUser.uid,
                displayName: resolvedDisplayName,
                username,
                email: firebaseUser.email,
                photoURL: resolvedPhotoURL,
                figureDisplay: null,
                createdAt: serverTimestamp(),
                lastLoginAt: serverTimestamp(),
              }, { merge: true });
            } else {
              const existingData = userDoc.data();
              if (existingData?.displayName && !pending?.displayName) {
                resolvedDisplayName = existingData.displayName;
              }
              if (existingData?.photoURL) {
                resolvedPhotoURL = existingData.photoURL;
              }
              if (existingData?.figureDisplay === 'card' || existingData?.figureDisplay === 'list') {
                resolvedFigureDisplay = existingData.figureDisplay;
              }
              await setDoc(userRef, {
                userId: firebaseUser.uid,
                username: existingData?.username || username,
                email: existingData?.email || firebaseUser.email,
                displayName: resolvedDisplayName,
                lastLoginAt: serverTimestamp(),
              }, { merge: true });
            }
          } catch (e) {
            console.warn('Could not sync custom user profile to Firestore:', e);
          }

          const customUser: AppUser = {
            uid: firebaseUser.uid,
            displayName: resolvedDisplayName,
            photoURL: resolvedPhotoURL,
            email: firebaseUser.email,
            emailVerified: true,
            username,
            isCustomAuth: true,
            cloudFirestoreVerified: true,
            figureDisplay: resolvedFigureDisplay,
          };
          localStorage.setItem('kuradex_custom_auth', JSON.stringify(customUser));
          setRawFigureDisplay(resolvedFigureDisplay);
          setUser(customUser);
          setLoading(false);
          return;
        }

        // Standard Google / external Firebase Auth user
        localStorage.removeItem('kuradex_custom_auth');
        let resolvedFigureDisplay: FigureDisplayMode | null = null;
        try {
          const userRef = doc(db, 'users', firebaseUser.uid);
          const userDoc = await getDoc(userRef);

          if (!userDoc.exists()) {
            await setDoc(userRef, {
              userId: firebaseUser.uid,
              displayName: firebaseUser.displayName || 'Collector',
              email: firebaseUser.email || null,
              photoURL: firebaseUser.photoURL || null,
              figureDisplay: null,
              createdAt: serverTimestamp(),
              lastLoginAt: serverTimestamp(),
            });
          } else {
            const existingData = userDoc.data();
            if (existingData?.figureDisplay === 'card' || existingData?.figureDisplay === 'list') {
              resolvedFigureDisplay = existingData.figureDisplay;
            }
            const updates: Record<string, any> = {};
            if (firebaseUser.email && existingData?.email !== firebaseUser.email) {
              updates.email = firebaseUser.email;
            }
            if (firebaseUser.displayName && !existingData?.displayName) {
              updates.displayName = firebaseUser.displayName;
            }
            if (firebaseUser.photoURL && !existingData?.photoURL) {
              updates.photoURL = firebaseUser.photoURL;
            }
            updates.lastLoginAt = serverTimestamp();
            await setDoc(userRef, updates, { merge: true });
          }
        } catch (e) {
          console.warn('Could not sync user profile to Firestore:', e);
        }
        setRawFigureDisplay(resolvedFigureDisplay);
        setUser(firebaseUser);
        setLoading(false);
      } else {
        if (!customUserLoaded) {
          const custom = localStorage.getItem('kuradex_custom_auth');
          if (custom) {
            try {
              const parsed = JSON.parse(custom);
              setRawFigureDisplay(parsed.figureDisplay === 'card' || parsed.figureDisplay === 'list' ? parsed.figureDisplay : null);
              setUser(parsed);
            } catch {
              setRawFigureDisplay(null);
              setUser(null);
            }
          } else {
            setRawFigureDisplay(null);
            setUser(null);
          }
          setLoading(false);
        }
      }
    });

    return unsubscribe;
  }, []);

  const migrateLegacyLocalDataToCloud = async (oldUid: string, newUid: string) => {
    if (!oldUid) return;
    const collectionsToMigrate: { storageKey: string; collectionName: string }[] = [
      { storageKey: `kuradex_figures_${oldUid}`, collectionName: 'actionFigures' },
      { storageKey: `kuradex_preorders_${oldUid}`, collectionName: 'preorders' },
      { storageKey: `kuradex_equipments_${oldUid}`, collectionName: 'equipments' },
      { storageKey: `kuradex_showcases_${oldUid}`, collectionName: 'showcases' },
    ];

    for (const { storageKey, collectionName } of collectionsToMigrate) {
      try {
        const raw = localStorage.getItem(storageKey);
        if (!raw) continue;
        const items = JSON.parse(raw);
        if (!Array.isArray(items) || items.length === 0) continue;

        for (const item of items) {
          const { id: _localId, ...rest } = item;
          await addDoc(collection(db, collectionName), {
            ...rest,
            userId: newUid,
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        console.warn(`Legacy migration notice for ${collectionName}:`, err);
      }
    }
  };

  const login = async () => {
    try {
      localStorage.removeItem('kuradex_custom_auth');
      await signInWithPopup(auth, googleProvider);
    } catch (error: any) {
      if (
        error?.code === 'auth/cancelled-popup-request' ||
        error?.code === 'auth/popup-closed-by-user'
      ) {
        console.info('Authentication popup closed or cancelled.');
        return;
      }
      console.error('Firebase Auth error:', error);
      throw error;
    }
  };

  const loginWithCredentials = async (username: string, password: string) => {
    const cleanUsername = username.trim().toLowerCase();
    if (!cleanUsername || !password) {
      throw new Error('Please enter both username and password.');
    }

    const syntheticEmail = `${cleanUsername}${INTERNAL_EMAIL_DOMAIN}`;
    pendingCustomProfileRef.current = { username: cleanUsername };

    // 1. Primary path: Firebase Auth Email/Password (works across all devices & standard Firestore rules)
    let emailAuthDisabled = false;
    try {
      const cred = await signInWithEmailAndPassword(auth, syntheticEmail, password);
      const firebaseUser = cred.user;

      let profileDisplayName = firebaseUser.displayName || cleanUsername;
      let profilePhotoURL = firebaseUser.photoURL || null;
      let profileFigureDisplay: FigureDisplayMode | null = null;

      try {
        const userRef = doc(db, 'users', firebaseUser.uid);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          const udata = userSnap.data();
          if (udata.displayName) profileDisplayName = udata.displayName;
          if (udata.photoURL) profilePhotoURL = udata.photoURL;
          if (udata.figureDisplay === 'card' || udata.figureDisplay === 'list') {
            profileFigureDisplay = udata.figureDisplay;
          }
        }
        await setDoc(userRef, {
          userId: firebaseUser.uid,
          displayName: profileDisplayName,
          username: cleanUsername,
          email: syntheticEmail,
          photoURL: profilePhotoURL,
          lastLoginAt: serverTimestamp(),
        }, { merge: true });
      } catch (err) {
        console.warn('Firestore user profile sync notice on login:', err);
      }

      const customUser: AppUser = {
        uid: firebaseUser.uid,
        displayName: profileDisplayName,
        photoURL: profilePhotoURL,
        email: syntheticEmail,
        emailVerified: true,
        username: cleanUsername,
        isCustomAuth: true,
        cloudFirestoreVerified: true,
        figureDisplay: profileFigureDisplay,
      };
      localStorage.setItem('kuradex_custom_auth', JSON.stringify(customUser));
      setRawFigureDisplay(profileFigureDisplay);
      setUser(customUser);
      pendingCustomProfileRef.current = null;
      return;
    } catch (authErr: any) {
      pendingCustomProfileRef.current = null;
      const code = authErr?.code || '';
      if (code === 'auth/too-many-requests') {
        throw new Error('Too many failed login attempts. Please wait a moment and try again.');
      }
      if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
        emailAuthDisabled = true;
      }
    }

    // 2. Fallback path: Direct Firestore 'accounts' collection lookup
    let accountData: any = null;
    let firestorePermissionBlocked = false;

    try {
      const accountRef = doc(db, 'accounts', cleanUsername);
      const accountSnap = await getDoc(accountRef);
      if (accountSnap.exists()) {
        accountData = accountSnap.data();
      }
    } catch (err: any) {
      if (isPermissionError(err)) {
        firestorePermissionBlocked = true;
      }
      console.warn('Firestore account lookup notice:', err?.message || err);
    }

    if (accountData && accountData.salt && accountData.passwordHash) {
      const isValid = await verifyPassword(password, accountData.salt, accountData.passwordHash).catch(() => false);
      if (!isValid) {
        throw new Error('Invalid username or password.');
      }

      // If Firebase Auth Email/Password is enabled, promote/link this legacy Firestore account so it gets a real Auth session
      if (!emailAuthDisabled) {
        try {
          pendingCustomProfileRef.current = {
            username: cleanUsername,
            displayName: accountData.displayName || accountData.displayUsername || cleanUsername,
          };
          const cred = await createUserWithEmailAndPassword(auth, syntheticEmail, password);
          const displayName = accountData.displayName || accountData.displayUsername || cleanUsername;
          await updateProfile(cred.user, { displayName });
          await setDoc(doc(db, 'users', cred.user.uid), {
            userId: cred.user.uid,
            displayName,
            username: cleanUsername,
            email: syntheticEmail,
            photoURL: null,
            createdAt: accountData.createdAt || serverTimestamp(),
            lastLoginAt: serverTimestamp(),
          }, { merge: true });
          if (accountData.userId && accountData.userId !== cred.user.uid) {
            await migrateLegacyLocalDataToCloud(accountData.userId, cred.user.uid);
          }
          await setDoc(doc(db, 'accounts', cleanUsername), { userId: cred.user.uid }, { merge: true }).catch(() => {});

          const customUser: AppUser = {
            uid: cred.user.uid,
            displayName,
            photoURL: null,
            email: syntheticEmail,
            emailVerified: true,
            username: cleanUsername,
            isCustomAuth: true,
            cloudFirestoreVerified: true,
          };
          localStorage.setItem('kuradex_custom_auth', JSON.stringify(customUser));
          setUser(customUser);
          pendingCustomProfileRef.current = null;
          return;
        } catch {
          pendingCustomProfileRef.current = null;
          // Fall through to using Firestore-verified account directly
        }
      }

      let profileDisplayName = accountData.displayName || accountData.displayUsername || cleanUsername;
      let profilePhotoURL = null;
      let profileFigureDisplay: FigureDisplayMode | null = null;
      const persistentUid = accountData.userId || `u_${cleanUsername}`;

      try {
        const userRef = doc(db, 'users', persistentUid);
        const userSnap = await getDoc(userRef);
        if (userSnap.exists()) {
          const udata = userSnap.data();
          if (udata.displayName) profileDisplayName = udata.displayName;
          if (udata.photoURL) profilePhotoURL = udata.photoURL;
          if (udata.figureDisplay === 'card' || udata.figureDisplay === 'list') {
            profileFigureDisplay = udata.figureDisplay;
          }
        }
        await setDoc(userRef, {
          userId: persistentUid,
          displayName: profileDisplayName,
          username: cleanUsername,
          email: syntheticEmail,
          photoURL: profilePhotoURL,
          lastLoginAt: serverTimestamp(),
        }, { merge: true });
      } catch {
        // Ignore non-critical profile update failure
      }

      const customUser: AppUser = {
        uid: persistentUid,
        displayName: profileDisplayName,
        photoURL: profilePhotoURL,
        email: syntheticEmail,
        emailVerified: true,
        username: cleanUsername,
        isCustomAuth: true,
        cloudFirestoreVerified: true,
        figureDisplay: profileFigureDisplay,
      };
      localStorage.setItem('kuradex_custom_auth', JSON.stringify(customUser));
      setRawFigureDisplay(profileFigureDisplay);
      setUser(customUser);
      return;
    }

    // 3. Check if a legacy device-local account exists from earlier local fallback and try migrating it to cloud
    let localAccountData: any = null;
    try {
      const localAccounts = JSON.parse(localStorage.getItem('kuradex_local_accounts') || '{}');
      if (localAccounts[cleanUsername]) {
        localAccountData = localAccounts[cleanUsername];
      }
    } catch {
      // ignore
    }

    if (localAccountData && localAccountData.salt && localAccountData.passwordHash) {
      const isValid = await verifyPassword(password, localAccountData.salt, localAccountData.passwordHash).catch(() => false);
      if (!isValid) {
        throw new Error('Invalid username or password.');
      }

      const displayName = localAccountData.displayName || localAccountData.displayUsername || cleanUsername;

      if (!emailAuthDisabled) {
        try {
          pendingCustomProfileRef.current = { username: cleanUsername, displayName };
          const cred = await createUserWithEmailAndPassword(auth, syntheticEmail, password);
          await updateProfile(cred.user, { displayName });
          await setDoc(doc(db, 'users', cred.user.uid), {
            userId: cred.user.uid,
            displayName,
            username: cleanUsername,
            email: syntheticEmail,
            photoURL: null,
            createdAt: serverTimestamp(),
            lastLoginAt: serverTimestamp(),
          }, { merge: true });
          await setDoc(doc(db, 'accounts', cleanUsername), {
            ...localAccountData,
            userId: cred.user.uid,
            createdAt: serverTimestamp(),
          }).catch(() => {});

          if (localAccountData.userId) {
            await migrateLegacyLocalDataToCloud(localAccountData.userId, cred.user.uid);
          }

          const customUser: AppUser = {
            uid: cred.user.uid,
            displayName,
            photoURL: null,
            email: syntheticEmail,
            emailVerified: true,
            username: cleanUsername,
            isCustomAuth: true,
            cloudFirestoreVerified: true,
          };
          localStorage.setItem('kuradex_custom_auth', JSON.stringify(customUser));
          setUser(customUser);
          pendingCustomProfileRef.current = null;
          return;
        } catch {
          pendingCustomProfileRef.current = null;
        }
      }

      if (!firestorePermissionBlocked) {
        try {
          const persistentUid = localAccountData.userId || `u_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
          await setDoc(doc(db, 'accounts', cleanUsername), {
            ...localAccountData,
            userId: persistentUid,
            createdAt: serverTimestamp(),
          });
          await setDoc(doc(db, 'users', persistentUid), {
            userId: persistentUid,
            displayName,
            username: cleanUsername,
            email: syntheticEmail,
            photoURL: null,
            createdAt: serverTimestamp(),
          }, { merge: true });

          const customUser: AppUser = {
            uid: persistentUid,
            displayName,
            photoURL: null,
            email: syntheticEmail,
            emailVerified: true,
            username: cleanUsername,
            isCustomAuth: true,
            cloudFirestoreVerified: true,
          };
          localStorage.setItem('kuradex_custom_auth', JSON.stringify(customUser));
          setUser(customUser);
          return;
        } catch {
          // ignore
        }
      }
    }

    if (emailAuthDisabled && firestorePermissionBlocked) {
      throw new Error(
        'Cloud sign-in is unavailable: enable Email/Password sign-in in Firebase Console or deploy Firestore security rules.'
      );
    }

    throw new Error('Invalid username or password.');
  };

  const registerWithCredentials = async (
    username: string,
    password: string,
    displayName: string
  ) => {
    const cleanUsername = username.trim().toLowerCase();
    const cleanDisplayName = displayName.trim();

    if (!cleanUsername) {
      throw new Error('Username is required.');
    }
    if (cleanUsername.length < 3) {
      throw new Error('Username must be at least 3 characters long.');
    }
    if (!/^[a-zA-Z0-9_\-]+$/.test(cleanUsername)) {
      throw new Error('Username can only contain letters, numbers, underscores, and hyphens.');
    }
    if (!password) {
      throw new Error('Password is required.');
    }
    if (password.length < 6) {
      throw new Error('Password must be at least 6 characters long.');
    }
    if (!cleanDisplayName) {
      throw new Error('Display name is required.');
    }

    const syntheticEmail = `${cleanUsername}${INTERNAL_EMAIL_DOMAIN}`;

    // Encrypt password before saving
    const salt = generateSalt();
    const passwordHash = await hashPassword(password, salt);

    // 1. Primary path: Create a real cross-platform Firebase Auth account using Email/Password
    pendingCustomProfileRef.current = { username: cleanUsername, displayName: cleanDisplayName };
    let emailAuthDisabled = false;

    try {
      const cred = await createUserWithEmailAndPassword(auth, syntheticEmail, password);
      const firebaseUser = cred.user;
      const userId = firebaseUser.uid;

      await updateProfile(firebaseUser, { displayName: cleanDisplayName });

      // Ensure user profile is saved to Firestore 'users' collection so it appears in Administration & Showcase
      await setDoc(doc(db, 'users', userId), {
        userId,
        displayName: cleanDisplayName,
        username: cleanUsername,
        email: syntheticEmail,
        photoURL: null,
        figureDisplay: null,
        createdAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      }, { merge: true });

      const accountRecord = {
        username: cleanUsername,
        displayUsername: username.trim(),
        displayName: cleanDisplayName,
        userId,
        email: syntheticEmail,
        salt,
        passwordHash,
        createdAt: serverTimestamp(),
      };

      // Best-effort save to 'accounts' collection as well
      await setDoc(doc(db, 'accounts', cleanUsername), accountRecord).catch((err) => {
        console.warn('Accounts collection mirror notice:', err?.message || err);
      });

      const customUser: AppUser = {
        uid: userId,
        displayName: cleanDisplayName,
        photoURL: null,
        email: syntheticEmail,
        emailVerified: true,
        username: cleanUsername,
        isCustomAuth: true,
        cloudFirestoreVerified: true,
        figureDisplay: null,
      };

      localStorage.setItem('kuradex_custom_auth', JSON.stringify(customUser));
      setRawFigureDisplay(null);
      setUser(customUser);
      pendingCustomProfileRef.current = null;
      return;
    } catch (authErr: any) {
      pendingCustomProfileRef.current = null;
      const code = authErr?.code || '';
      if (code === 'auth/email-already-in-use') {
        throw new Error('Username is already taken. Please choose another.');
      }
      if (code === 'auth/weak-password') {
        throw new Error('Password must be at least 6 characters long.');
      }
      if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
        emailAuthDisabled = true;
      } else {
        throw authErr;
      }
    }

    // 2. Fallback path (if Email/Password provider is disabled in Firebase Console):
    // Must succeed in writing to Firestore directly; NEVER silently create a device-only localStorage account.
    if (emailAuthDisabled) {
      try {
        const existingAccount = await getDoc(doc(db, 'accounts', cleanUsername));
        if (existingAccount.exists()) {
          throw new Error('Username is already taken. Please choose another.');
        }

        const userId = `u_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

        await setDoc(doc(db, 'accounts', cleanUsername), {
          username: cleanUsername,
          displayUsername: username.trim(),
          displayName: cleanDisplayName,
          userId,
          email: syntheticEmail,
          salt,
          passwordHash,
          createdAt: serverTimestamp(),
        });

        await setDoc(doc(db, 'users', userId), {
          userId,
          displayName: cleanDisplayName,
          username: cleanUsername,
          email: syntheticEmail,
          photoURL: null,
          figureDisplay: null,
          createdAt: serverTimestamp(),
          lastLoginAt: serverTimestamp(),
        }, { merge: true });

        const customUser: AppUser = {
          uid: userId,
          displayName: cleanDisplayName,
          photoURL: null,
          email: syntheticEmail,
          emailVerified: true,
          username: cleanUsername,
          isCustomAuth: true,
          cloudFirestoreVerified: true,
          figureDisplay: null,
        };

        localStorage.setItem('kuradex_custom_auth', JSON.stringify(customUser));
        setRawFigureDisplay(null);
        setUser(customUser);
        return;
      } catch (firestoreErr: any) {
        if (firestoreErr?.message === 'Username is already taken. Please choose another.') {
          throw firestoreErr;
        }
        if (isPermissionError(firestoreErr)) {
          throw new Error(
            'Cross-device registration is blocked by Firebase settings: please enable Email/Password sign-in in Firebase Console (Authentication -> Sign-in method) or deploy the updated Firestore rules.'
          );
        }
        throw firestoreErr;
      }
    }
  };

  const logout = async () => {
    localStorage.removeItem('kuradex_custom_auth');
    try {
      await signOut(auth);
    } catch {
      // Ignored
    }
    setRawFigureDisplay(null);
    setUser(null);
  };

  const updateUserProfile = async (data: { displayName?: string; photoURL?: string }) => {
    if (auth.currentUser) {
      await updateProfile(auth.currentUser, {
        displayName: data.displayName,
        photoURL: data.photoURL,
      });
    }

    if (user?.uid) {
      const userRef = doc(db, 'users', user.uid);
      await setDoc(userRef, {
        ...data,
        updatedAt: serverTimestamp(),
      }, { merge: true });

      const stored = localStorage.getItem('kuradex_custom_auth');
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          const updated = { ...parsed, ...data };
          localStorage.setItem('kuradex_custom_auth', JSON.stringify(updated));
        } catch {
          // ignore
        }
      }

      setUser((prev) => (prev ? { ...prev, ...data } : null));
    }
  };

  const getFigureDisplay = async (): Promise<FigureDisplayMode> => {
    if (!user?.uid) return DEFAULT_FIGURE_DISPLAY;
    return getFigureDisplayPreference(user.uid);
  };

  const setFigureDisplay = async (mode: FigureDisplayMode): Promise<void> => {
    if (!user?.uid) {
      throw new Error('You must be signed in to update preferences.');
    }

    const previousRaw = rawFigureDisplay;
    setRawFigureDisplay(mode);

    try {
      await saveFigureDisplayPreference(user.uid, mode);
      const stored = localStorage.getItem('kuradex_custom_auth');
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          localStorage.setItem('kuradex_custom_auth', JSON.stringify({ ...parsed, figureDisplay: mode }));
        } catch {
          // ignore
        }
      }
      setUser((prev) => (prev && (prev as AppUser).isCustomAuth ? { ...prev, figureDisplay: mode } : prev));
    } catch (error) {
      setRawFigureDisplay(previousRaw);
      throw error;
    }
  };

  const figureDisplay = resolveFigureDisplay(rawFigureDisplay);

  const adminEmail = process.env.ADMIN_EMAIL || '';
  const isAdmin = !!(
    user &&
    (
      (user.email && (
        (adminEmail && user.email.toLowerCase() === adminEmail.toLowerCase()) ||
        user.email.toLowerCase() === 'jkninja238@gmail.com' ||
        user.email.toLowerCase() === 'admin@kuradex.com'
      )) ||
      (user as AppUser).username === 'admin'
    )
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAdmin,
        figureDisplay,
        getFigureDisplay,
        setFigureDisplay,
        login,
        loginWithCredentials,
        registerWithCredentials,
        logout,
        updateUserProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
