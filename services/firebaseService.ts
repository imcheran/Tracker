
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

// --- Top-Level Initialization ---
// Using a singleton pattern to ensure only one instance of the app is created.
let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let db: Firestore | undefined;

try {
    if (getApps().length === 0) {
        app = initializeApp(firebaseConfig);
    } else {
        app = getApp();
    }
} catch (error) {
    console.error("Critical: Failed to get/init Firebase App", error);
}

// Initialize Auth
if (app) {
    try {
        auth = getAuth(app);
        // Set persistence immediately if auth is available
        if (auth) {
            setPersistence(auth, browserLocalPersistence).catch(err => 
                console.warn("Auth persistence warning:", err)
            );
        }
    } catch (e) {
        console.error("Critical: Failed to initialize Firebase Auth", e);
    }
}

// Initialize Firestore
if (app) {
    try {
        // Attempt to initialize with persistence first
        db = initializeFirestore(app, {
            localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
        });
    } catch (e) {
        // Fallback if persistence fails or if Firestore was already initialized elsewhere
        // This is common in hot-reload environments
        try {
            db = getFirestore(app);
        } catch (e2) {
            console.error("Critical: Failed to initialize Firestore", e2);
        }
    }
}

let analytics;
if (typeof window !== 'undefined' && app) {
  try {
    analytics = getAnalytics(app);
  } catch (e) {
    console.warn("Analytics failed to load", e);
  }
}

// Capacitor Google Auth Init (Native Only)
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

// --- API Exports ---

export const initFirebase = (): boolean => {
  return !!app;
};

export const loginWithGoogle = async (): Promise<{ user: any; accessToken: string }> => {
  if (!auth) throw new Error("Firebase Auth not initialized - check console for errors. App may need refresh.");
  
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
      // Force account selection to avoid stuck states with cookies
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
  } catch (error) {
    console.error("Google login error", error);
    throw error;
  }
};

export const logoutUser = async (): Promise<void> => {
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
    if (!auth) {
        // If auth failed to load, return null immediately so app doesn't hang waiting
        console.warn("Auth not initialized, returning null user");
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
    if (!db) return;
    try {
        const sanitized = JSON.parse(JSON.stringify(data));
        await setDoc(doc(db, "users", uid), sanitized, { merge: true });
    } catch (e) {
        console.error("Error saving data to Firestore", e);
    }
};

export const loadUserDataFromFirestore = async (uid: string) => {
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
