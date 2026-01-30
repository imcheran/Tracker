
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

// --- Singleton State ---
let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let analyticsInstance: any | null = null;

// --- Internal Helper: Get or Initialize App ---
const getFirebaseApp = (): FirebaseApp => {
    if (appInstance) return appInstance;
    
    try {
        if (getApps().length > 0) {
            appInstance = getApp();
        } else {
            appInstance = initializeApp(firebaseConfig);
        }
    } catch (error) {
        console.error("Firebase App Init Error:", error);
        // Fallback: try to get default app even if check failed
        appInstance = getApp(); 
    }
    return appInstance!;
};

// --- Internal Helper: Get or Initialize Auth ---
const getFirebaseAuth = (): Auth => {
    if (authInstance) return authInstance;

    try {
        const app = getFirebaseApp();
        authInstance = getAuth(app);
        
        // Optimistically set persistence, don't await
        setPersistence(authInstance, browserLocalPersistence).catch(e => 
            console.warn("Auth Persistence Warning:", e)
        );
    } catch (error) {
        console.error("Firebase Auth Init Error:", error);
        throw new Error("Failed to initialize authentication service.");
    }
    return authInstance!;
};

// --- Internal Helper: Get or Initialize Firestore ---
const getFirebaseDb = (): Firestore => {
    if (dbInstance) return dbInstance;

    try {
        const app = getFirebaseApp();
        try {
            dbInstance = initializeFirestore(app, {
                localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
            });
        } catch (e) {
            console.warn("Advanced Firestore persistence failed, using default:", e);
            dbInstance = getFirestore(app);
        }
    } catch (error) {
        console.error("Firestore Init Error:", error);
        // Retry basic init
        const app = getFirebaseApp();
        dbInstance = getFirestore(app);
    }
    return dbInstance!;
};

// --- Initialization Export (Optional Explicit Call) ---
export const initFirebase = (): boolean => {
    try {
        getFirebaseApp();
        getFirebaseAuth();
        getFirebaseDb();
        
        if (typeof window !== 'undefined' && !analyticsInstance) {
            try {
                analyticsInstance = getAnalytics(getFirebaseApp());
            } catch (e) { /* ignore adblockers */ }
        }

        if (Capacitor.isNativePlatform()) {
            GoogleAuth.initialize({
                clientId: '965709257556-i7958klip6ut3mb5fgaffh2p55q3attn.apps.googleusercontent.com',
                scopes: ['profile', 'email', 'https://www.googleapis.com/auth/calendar.events'],
                grantOfflineAccess: false,
            }).catch(e => console.warn("GoogleAuth Plugin Init:", e));
        }
        
        return true;
    } catch (e) {
        console.error("Firebase Complete Init Failed:", e);
        return false;
    }
};

// --- Public API ---

export const loginWithGoogle = async (): Promise<{ user: any; accessToken: string }> => {
  const auth = getFirebaseAuth();
  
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
        throw new Error("Login cancelled.");
    }
    if (error.code === 'auth/unauthorized-domain') {
        throw new Error("Domain not authorized in Firebase Console.");
    }
    throw error;
  }
};

export const logoutUser = async (): Promise<void> => {
  const auth = getFirebaseAuth();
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
    try {
        const auth = getFirebaseAuth();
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
    } catch (e) {
        console.error("Auth Subscription Failed:", e);
        callback(null);
        return () => {};
    }
};

export const saveUserDataToFirestore = async (uid: string, data: any) => {
    try {
        const db = getFirebaseDb();
        const sanitized = JSON.parse(JSON.stringify(data));
        await setDoc(doc(db, "users", uid), sanitized, { merge: true });
    } catch (e) {
        console.error("Error saving data to Firestore", e);
    }
};

export const loadUserDataFromFirestore = async (uid: string) => {
    try {
        const db = getFirebaseDb();
        const docRef = doc(db, "users", uid);
        const docSnap = await getDoc(docRef);
        return docSnap.exists() ? docSnap.data() : null;
    } catch (e) {
        console.error("Error loading data from Firestore", e);
        return null;
    }
};

export const subscribeToDataChanges = (uid: string, callback: (data: any) => void) => {
    try {
        const db = getFirebaseDb();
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
    } catch (e) {
        console.error("Data Subscription Failed:", e);
        return () => {};
    }
};
