import { initializeApp } from "firebase/app";
import { getAuth, signInWithCredential, GoogleAuthProvider, signOut, onAuthStateChanged, setPersistence, browserLocalPersistence } from "firebase/auth";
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
    if (!app) {
      app = initializeApp(firebaseConfig);
      analytics = getAnalytics(app);
      auth = getAuth(app);
      db = getFirestore(app);
      
      // Initialize Google Auth for Capacitor (Mobile)
      if (Capacitor.isNativePlatform()) {
        GoogleAuth.initialize({
          clientId: '965709257556-i7958klip6ut3mb5fgaffh2p55q3attn.apps.googleusercontent.com',
          scopes: ['profile', 'email', 'https://www.googleapis.com/auth/calendar.events'],
          grantOfflineAccess: true,
        });
      }
      
      console.log("Firebase initialized successfully");
    }
    return true;
  } catch (error) {
    console.error("Firebase initialization error", error);
    return false;
  }
};

export const loginWithGoogle = async (): Promise<{ user: any; accessToken: string }> => {
  if (!auth) initFirebase();

  try {
    await setPersistence(auth, browserLocalPersistence);

    // Check if running on native platform (Android/iOS) or web
    if (Capacitor.isNativePlatform()) {
      // NATIVE MOBILE LOGIN (Capacitor)
      console.log("Using Capacitor Google Auth for native platform");
      
      const googleUser = await GoogleAuth.signIn();
      
      // Create Firebase credential from Google Auth
      const credential = GoogleAuthProvider.credential(googleUser.authentication.idToken);
      
      // Sign in to Firebase with the credential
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
      // WEB LOGIN (Browser - your Vercel site)
      console.log("Using web popup for browser");
      const provider = new GoogleAuthProvider();
      provider.addScope('https://www.googleapis.com/auth/calendar.events');

      const { signInWithPopup } = await import('firebase/auth');
      const result = await signInWithPopup(auth, provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const token = credential?.accessToken || '';
      const user = result.user;

      return {
        user: {
          uid: user.uid,
          displayName: user.displayName,
          email: user.email,
          photoURL: user.photoURL
        },
        accessToken: token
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
    // Sign out from Capacitor Google Auth if on native platform
    if (Capacitor.isNativePlatform()) {
      await GoogleAuth.signOut();
    }
    
    await signOut(auth);
    console.log("Logged out from Firebase");
  } catch (error) {
    console.error("Sign out error", error);
  }
};

export const subscribeToAuthChanges = (callback: (user: any) => void) => {
    if (!auth) initFirebase();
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
    try {
        const docRef = doc(db, "users", uid);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
            return docSnap.data();
        } else {
            console.log("No such document!");
            return null;
        }
    } catch (e) {
        console.error("Error loading data from Firestore", e);
        return null;
    }
};

export const subscribeToDataChanges = (uid: string, callback: (data: any) => void) => {
    if (!db) initFirebase();
    const docRef = doc(db, "users", uid);
    
    console.log("Setting up snapshot listener for:", uid);
    
    return onSnapshot(docRef, 
        (doc) => {
            if (doc.exists()) {
                console.log("Snapshot received from Firestore");
                callback(doc.data());
            } else {
                console.log("Snapshot received but document does not exist");
            }
        }, 
        (error) => {
            console.error("Snapshot listener error:", error);
        }
    );
};