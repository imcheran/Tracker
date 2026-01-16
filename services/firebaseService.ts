
import { initializeApp, getApps, getApp } from "firebase/app";
import { 
  getAuth, 
  signInWithCredential, 
  GoogleAuthProvider, 
  signOut, 
  onAuthStateChanged, 
  setPersistence, 
  browserLocalPersistence,
  initializeAuth,
  indexedDBLocalPersistence,
  browserSessionPersistence,
  signInWithPopup
} from "firebase/auth";
import { getAnalytics } from "firebase/analytics";
import { getFirestore, doc, setDoc, getDoc, onSnapshot } from "firebase/firestore";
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

let app: any;
let auth: any;
let analytics: any;
let db: any;

export const initFirebase = (): boolean => {
  try {
    // Check if Firebase is already initialized to prevent duplicate initialization errors
    if (getApps().length === 0) {
      app = initializeApp(firebaseConfig);
      console.log("Firebase App initialized");
    } else {
      app = getApp();
      console.log("Using existing Firebase App");
    }

    // Initialize Auth with robust fallback
    try {
        if (!auth) {
            // Try standard getAuth first
            try {
                auth = getAuth(app);
            } catch (authError: any) {
                // If standard init fails (e.g. tree shaking issues), use explicit initializeAuth
                console.warn("getAuth(app) failed, attempting explicit initializeAuth...", authError);
                auth = initializeAuth(app, {
                    persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence]
                });
            }
        }
    } catch (e) {
        console.warn("Auth initialization failed, retrying with default instance:", e);
        try {
            auth = getAuth();
        } catch (e2) {
            console.error("Critical: Auth could not be initialized:", e2);
        }
    }

    // Initialize Firestore
    try {
        if (!db) {
            db = getFirestore(app);
        }
    } catch (e) {
        console.error("Firestore initialization failed:", e);
    }
      
    // Initialize Analytics optionally
    try {
      if (!analytics && typeof window !== 'undefined') {
        analytics = getAnalytics(app);
      }
    } catch (e) {
      console.warn("Firebase Analytics skipped:", e);
    }
      
    // Initialize Google Auth for Capacitor (Mobile)
    if (Capacitor.isNativePlatform()) {
      try {
          GoogleAuth.initialize({
            clientId: '965709257556-i7958klip6ut3mb5fgaffh2p55q3attn.apps.googleusercontent.com',
            scopes: ['profile', 'email', 'https://www.googleapis.com/auth/calendar.events'],
            grantOfflineAccess: true,
          });
      } catch (e) {
          console.warn("Capacitor GoogleAuth init warning:", e);
      }
    }
      
    console.log("Firebase services initialized");
    return !!auth; 
  } catch (error) {
    console.error("Firebase overall initialization error", error);
    return false;
  }
};

export const loginWithGoogle = async (): Promise<{ user: any; accessToken: string }> => {
  if (!auth) initFirebase();
  if (!auth) throw new Error("Firebase Auth not initialized");

  try {
    // Only set persistence if it's not already handled by initializeAuth
    try {
        await setPersistence(auth, browserLocalPersistence);
    } catch (e) {
        console.log("Persistence already set or failed:", e);
    }

    if (Capacitor.isNativePlatform()) {
      console.log("Using Capacitor Google Auth for native platform");
      const googleUser = await GoogleAuth.signIn();
      const credential = GoogleAuthProvider.credential(googleUser.authentication.idToken);
      const result = await signInWithCredential(auth, credential);
      const user = result.user;

      return {
        user: {
          uid: user.uid,
          displayName: user.displayName,
          email: user.email,
          photoURL: user.photoURL
        },
        accessToken: googleUser.authentication.accessToken || ''
      };
    } else {
      console.log("Using web popup for browser");
      const provider = new GoogleAuthProvider();
      provider.addScope('https://www.googleapis.com/auth/calendar.events');

      const result = await signInWithPopup(auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      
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
  if (!auth) initFirebase();
  try {
    if (Capacitor.isNativePlatform()) {
      await GoogleAuth.signOut();
    }
    if (auth) await signOut(auth);
    console.log("Logged out from Firebase");
  } catch (error) {
    console.error("Sign out error", error);
  }
};

export const subscribeToAuthChanges = (callback: (user: any) => void) => {
    if (!auth) initFirebase();
    if (!auth) {
        console.error("Auth is not initialized for subscription");
        callback(null);
        return () => {};
    }
    return onAuthStateChanged(auth, (user) => {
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
    if (!db) initFirebase();
    if (!db) return;
    try {
        const sanitized = JSON.parse(JSON.stringify(data));
        await setDoc(doc(db, "users", uid), sanitized, { merge: true });
        console.log("Data saved to Firestore for user:", uid);
    } catch (e) {
        console.error("Error saving data to Firestore", e);
    }
};

export const loadUserDataFromFirestore = async (uid: string) => {
    if (!db) initFirebase();
    if (!db) return null;
    try {
        const docRef = doc(db, "users", uid);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
            return docSnap.data();
        } else {
            return null;
        }
    } catch (e) {
        console.error("Error loading data from Firestore", e);
        return null;
    }
};

export const subscribeToDataChanges = (uid: string, callback: (data: any) => void) => {
    if (!db) initFirebase();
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
