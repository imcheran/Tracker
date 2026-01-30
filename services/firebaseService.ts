
import { initializeApp, getApps, getApp, FirebaseApp } from "firebase/app";
import { 
  getAuth, 
  signInWithCredential, 
  GoogleAuthProvider, 
  signOut, 
  onAuthStateChanged, 
  signInWithPopup,
  User,
  browserLocalPersistence,
  setPersistence,
  Auth
} from "firebase/auth";
import { getAnalytics } from "firebase/analytics";
import { 
  getFirestore, 
  doc, 
  setDoc, 
  getDoc, 
  onSnapshot,
  initializeFirestore, 
  persistentLocalCache, 
  persistentMultipleTabManager,
  Firestore
} from "firebase/firestore";
import { GoogleAuth } from '@codetrix-studio/capacitor-google-auth';
import { Capacitor } from '@capacitor/core';

const firebaseConfig = {
  apiKey: "AIzaSyBliJyouiIZ0opeozDFvjUkcFBzVruOBzI",
  authDomain: "tracker-8fefe.firebaseapp.com",
  projectId: "tracker-8fefe",
  storageBucket: "tracker-8fefe.firebasestorage.app",
  messagingSenderId: "965709257556",
  appId: "1:965709257556:web:956f5086d934ad2ed946c1",
  measurementId: "G-131FE9F98E"
};

// --- Singleton Instances ---
let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let db: Firestore | undefined;
let analytics: any | undefined;

// --- Initialization Logic ---
const ensureInitialized = () => {
    // 1. Initialize App
    try {
        if (!getApps().length) {
            app = initializeApp(firebaseConfig);
        } else {
            app = getApp();
        }
    } catch (error) {
        console.error("Critical: Firebase App Initialization Failed", error);
        return false;
    }

    // 2. Initialize Auth
    if (app && !auth) {
        try {
            auth = getAuth(app);
            // Set persistence to LOCAL (survives browser restart)
            setPersistence(auth, browserLocalPersistence).catch(err => 
                console.warn("Auth persistence warning:", err)
            );
        } catch (error) {
            console.error("Critical: Firebase Auth Initialization Failed", error);
        }
    }

    // 3. Initialize Firestore
    if (app && !db) {
        try {
            // Try modern persistence first
            db = initializeFirestore(app, {
                localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
            });
        } catch (e) {
            // Fallback to standard if complex persistence fails (e.g. multiple tabs open in some browsers)
            console.warn("Firestore persistence init failed, falling back to standard:", e);
            try {
                db = getFirestore(app);
            } catch (e2) {
                console.error("Critical: Firebase Firestore Initialization Failed", e2);
            }
        }
    }

    // 4. Initialize Analytics (Client-side only)
    if (app && !analytics && typeof window !== 'undefined') {
        try {
            analytics = getAnalytics(app);
        } catch (e) {
            console.warn("Analytics failed to load (likely adblocker):", e);
        }
    }

    // 5. Initialize Capacitor Google Auth (Native Only)
    if (Capacitor.isNativePlatform()) {
        try {
            GoogleAuth.initialize({
                clientId: '965709257556-i7958klip6ut3mb5fgaffh2p55q3attn.apps.googleusercontent.com',
                scopes: ['profile', 'email', 'https://www.googleapis.com/auth/calendar.events'],
                grantOfflineAccess: false,
            });
        } catch (e) {
            console.warn("GoogleAuth plugin init warning:", e);
        }
    }

    // Return true if at least App is ready. Auth/DB checked individually by consumers.
    return !!app;
};

// Attempt initialization immediately on module load
ensureInitialized();

// --- API Exports ---

export const initFirebase = (): boolean => {
  return ensureInitialized();
};

export const loginWithGoogle = async (): Promise<{ user: any; accessToken: string }> => {
  ensureInitialized();
  
  if (!auth) {
      throw new Error("Firebase Auth could not be initialized. Please refresh the page or check your connection.");
  }
  
  try {
    if (Capacitor.isNativePlatform()) {
      const googleUser = await GoogleAuth.signIn();
      const credential = GoogleAuthProvider.credential(googleUser.authentication.idToken);
      const result = await signInWithCredential(auth, credential);
      return {
        user: {
          uid: result.user.uid,
          displayName: result.user.displayName,
          email: result.user.email,
          photoURL: result.user.photoURL
        },
        accessToken: googleUser.authentication.accessToken || ''
      };
    } else {
      const provider = new GoogleAuthProvider();
      provider.addScope('https://www.googleapis.com/auth/calendar.events');
      // Force prompt to ensure user can select account if session is stale
      provider.setCustomParameters({ prompt: 'select_account' });
      
      const result = await signInWithPopup(auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      
      if (credential?.accessToken) {
        localStorage.setItem('google_access_token', credential.accessToken);
      }

      return {
        user: {
          uid: result.user.uid,
          displayName: result.user.displayName,
          email: result.user.email,
          photoURL: result.user.photoURL
        },
        accessToken: credential?.accessToken || ''
      };
    }
  } catch (error: any) {
    console.error("Google login error", error);
    if (error.code === 'auth/popup-closed-by-user') {
        throw new Error("Login cancelled. Please try again.");
    }
    if (error.code === 'auth/unauthorized-domain') {
        throw new Error("Domain not authorized in Firebase Console.");
    }
    throw error;
  }
};

export const logoutUser = async (): Promise<void> => {
  ensureInitialized();
  if (!auth) return;
  try {
    localStorage.removeItem('google_access_token');
    if (Capacitor.isNativePlatform()) {
      await GoogleAuth.signOut();
    }
    await signOut(auth);
  } catch (error) {
    console.error("Sign out error", error);
  }
};

export const subscribeToAuthChanges = (callback: (user: any) => void) => {
    ensureInitialized();
    if (!auth) {
        console.warn("Auth init failed during subscription, returning null");
        callback(null);
        return () => {};
    }
    return onAuthStateChanged(auth, (user: User | null) => {
        if (user) {
            callback({
                uid: user.uid,
                displayName: user.displayName,
                email: user.email,
                photoURL: user.photoURL
            });
        } else {
            callback(null);
        }
    });
};

export const saveUserDataToFirestore = async (uid: string, data: any) => {
    ensureInitialized();
    if (!db) {
        console.error("Firestore not initialized, cannot save data");
        return;
    }
    try {
        const sanitized = JSON.parse(JSON.stringify(data));
        await setDoc(doc(db, "users", uid), sanitized, { merge: true });
    } catch (e) {
        console.error("Error saving data to Firestore", e);
    }
};

export const loadUserDataFromFirestore = async (uid: string) => {
    ensureInitialized();
    if (!db) return null;
    try {
        const docRef = doc(db, "users", uid);
        const docSnap = await getDoc(docRef);
        return docSnap.exists() ? docSnap.data() : null;
    } catch (e) {
        console.error("Error loading data from Firestore", e);
        return null;
    }
};

export const subscribeToDataChanges = (uid: string, callback: (data: any) => void) => {
    ensureInitialized();
    if (!db) return () => {};
    return onSnapshot(doc(db, "users", uid), 
        (doc) => {
            if (doc.exists()) {
                callback(doc.data());
            }
        }, 
        (error) => {
            console.error("Snapshot listener error:", error);
        }
    );
};
