import { initializeApp } from "firebase/app";
import { getAuth, signInWithPopup, signInWithCredential, GoogleAuthProvider, signOut, onAuthStateChanged, setPersistence, browserLocalPersistence } from "firebase/auth";
import { getAnalytics } from "firebase/analytics";
import { getFirestore, doc, setDoc, getDoc, onSnapshot } from "firebase/firestore";
import { Capacitor } from '@capacitor/core';
import { GoogleAuth } from '@codetrix-studio/capacitor-google-auth';

// Helper to determine the correct auth domain based on the running environment
const getAuthDomain = () => {
  // If running on Vercel production, use the Vercel domain
  if (typeof window !== 'undefined' && window.location.hostname === 'tracker-ashen.vercel.app') {
    return "tracker-ashen.vercel.app";
  }
  // For Native APK, Localhost, or other environments, use the default Firebase domain
  return "tracker-8fefe.firebaseapp.com";
};

const firebaseConfig = {
  apiKey: "AIzaSyBliJyouiIZ0opeozDFvjUkcFBzVruOBzI",
  authDomain: getAuthDomain(),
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
      console.log("Initializing Firebase. Platform:", Capacitor.getPlatform());
      console.log("AuthDomain configured as:", firebaseConfig.authDomain);
      
      app = initializeApp(firebaseConfig);
      analytics = getAnalytics(app);
      auth = getAuth(app);
      db = getFirestore(app);
      
      // Initialize Capacitor Google Auth if native
      if (Capacitor.isNativePlatform()) {
          console.log("Initializing Native GoogleAuth Plugin");
          GoogleAuth.initialize({
              clientId: 'REPLACE_WITH_YOUR_WEB_CLIENT_ID.apps.googleusercontent.com', // Ensure this matches capacitor.config.ts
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

  // --- Native Login (APK/IPA) ---
  if (Capacitor.isNativePlatform()) {
      try {
          console.log("Attempting Native Google Sign-In");
          const googleUser = await GoogleAuth.signIn();
          console.log("Native Sign-In Response:", googleUser);
          
          const idToken = googleUser.authentication.idToken;
          const accessToken = googleUser.authentication.accessToken; // Used for GCal API

          // Sign in to Firebase with the Google ID Token
          const credential = GoogleAuthProvider.credential(idToken);
          const result = await signInWithCredential(auth, credential);
          
          return {
              user: {
                  uid: result.user.uid,
                  displayName: result.user.displayName,
                  email: result.user.email,
                  photoURL: result.user.photoURL
              },
              accessToken: accessToken
          };
      } catch (error) {
          console.error("Native Google login error", error);
          throw error;
      }
  } 
  
  // --- Web Login (Browser/PWA) ---
  else {
      console.log("Attempting Web Google Sign-In (Popup)");
      const provider = new GoogleAuthProvider();
      // Request Calendar scope to support calendar sync features
      provider.addScope('https://www.googleapis.com/auth/calendar.events');

      try {
        await setPersistence(auth, browserLocalPersistence);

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
      } catch (error) {
        console.error("Google login error", error);
        throw error;
      }
  }
};

export const logoutUser = async (): Promise<void> => {
  if (!auth) initFirebase();
  try {
    await signOut(auth);
    if (Capacitor.isNativePlatform()) {
        await GoogleAuth.signOut();
    }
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
        // Sanitize data to remove undefined values which Firestore doesn't like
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