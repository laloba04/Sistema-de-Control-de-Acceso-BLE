import { initializeApp, FirebaseApp } from 'firebase/app';
import { initializeAuth, Auth, getAuth } from 'firebase/auth';
import { getFirestore, Firestore } from 'firebase/firestore';

// Firebase configuration interface
interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  databaseURL: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId: string;
}

// Your web app's Firebase configuration
const firebaseConfig: FirebaseConfig = {
  apiKey: "AIzaSyC26XiWrBEE2_5IWI7-CtNoxEro19_YwU8",
  authDomain: "reactaccess-b345d.firebaseapp.com",
  databaseURL: "https://reactaccess-b345d-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "reactaccess-b345d",
  storageBucket: "reactaccess-b345d.firebasestorage.app",
  messagingSenderId: "408593539020",
  appId: "1:408593539020:web:00d442e88a11e526284769",
  measurementId: "G-CYGQ0ET4R7"
};

// Initialize Firebase
const app: FirebaseApp = initializeApp(firebaseConfig);

// Initialize Auth (simplified for React Native)
const auth: Auth = getAuth(app);

const db: Firestore = getFirestore(app);

// Log initialization for debugging
console.log("Firebase initialized successfully");
console.log("Firebase auth:", auth ? "CONFIGURED" : "FAILED");
console.log("Firebase Firestore:", db ? "CONFIGURED" : "FAILED");

export { auth, db, app };
