import { initializeApp } from "firebase/app";
import { 
  getAuth, 
  signInWithPopup, 
  GoogleAuthProvider, 
  signOut, 
  onAuthStateChanged, 
  setPersistence, 
  browserLocalPersistence,
  signInWithCredential
} from "firebase/auth";
import { getAnalytics } from "firebase/analytics";
import { getFirestore, doc, setDoc, getDoc, onSnapshot } from "firebase/firestore";
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';

const firebaseConfig = {
  apiKey: "AIzaSyB2Y7lRwWryfNB89FYQOTzWyfjJsXb1fvY",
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

  // Unified scope for both platforms
  const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar';

  // Check if running on Native Platform (Android/iOS)
  if (Capacitor.isNativePlatform()) {
      try {
          const result = await FirebaseAuthentication.signInWithGoogle({
              scopes: [CALENDAR_SCOPE]
          });

          // Authenticate the Firebase JS SDK with the native credential.
          // This is critical for Firestore/Storage access.
          const credential = GoogleAuthProvider.credential(result.credential?.idToken, result.credential?.accessToken);
          await signInWithCredential(auth, credential);

          const user = result.user;
          const token = result.credential?.accessToken || ''; 
          
          return {
              user: {
                  uid: user.uid,
                  displayName: user.displayName,
                  email: user.email,
                  photoURL: user.photoUrl // Native plugin uses photoUrl (lowercase l)
              },
              accessToken: token
          };
      } catch (error) {
          console.error("Native Google login error", error);
          throw error;
      }
  } 
  
  // Fallback to Web (Popup)
  const provider = new GoogleAuthProvider();
  // Request Calendar scope to support calendar sync features
  provider.addScope(CALENDAR_SCOPE);

  try {
    // Explicitly set persistence to local to ensure state is preserved in WebView environments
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
};

export const logoutUser = async (): Promise<void> => {
  if (!auth) initFirebase();
  try {
    if (Capacitor.isNativePlatform()) {
        await FirebaseAuthentication.signOut();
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
                // Optionally handle new user setup here if needed, 
                // but usually the first save handles creation.
            }
        }, 
        (error) => {
            console.error("Snapshot listener error:", error);
        }
    );
};