import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getAnalytics, isSupported } from 'firebase/analytics';

export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyBcXf6Um-Aphq5F_FZl34gRPH_6oNmF0Ps',
  authDomain: 'monolith-music-player-912b0.firebaseapp.com',
  projectId: 'monolith-music-player-912b0',
  storageBucket: 'monolith-music-player-912b0.firebasestorage.app',
  messagingSenderId: '497954372476',
  appId: '1:497954372476:web:ecf0eb257cfc3cf02102f9',
  measurementId: 'G-K0DQLC715H',
};

export const firebaseApp = getApps().length > 0 ? getApp() : initializeApp(FIREBASE_CONFIG);
export const firebaseAuth = getAuth(firebaseApp);

export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.addScope('email');
googleAuthProvider.addScope('profile');
googleAuthProvider.setCustomParameters({
  prompt: 'select_account',
});

// Initialize Analytics safely only where browser environment supports it
if (typeof window !== 'undefined') {
  isSupported()
    .then((supported) => {
      if (supported) {
        getAnalytics(firebaseApp);
      }
    })
    .catch(() => {
      // Ignore analytics errors in restricted browsers or headless environments
    });
}
