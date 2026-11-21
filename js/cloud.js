/* ===================================================================
   cloud.js — optional cloud sync for the Waypoint dataset.
   Uses Firebase Compatibility Libraries (v10.12+) for backwards compatibility.

   SETUP:
   1. Enable Firebase Authentication (Email/Password)
   2. Create an admin user in Firebase Console
   3. Configure Firebase config below
=================================================================== */

const WPCloud = (() => {
  const FIREBASE_CONFIG = {
    apiKey: "AIzaSyCVTXyMN6VaJNfJXS2ImKXbj9Pff-GTySw",
    authDomain: "ar-based-indoor-navigation.firebaseapp.com",
    projectId: "ar-based-indoor-navigation",
    storageBucket: "ar-based-indoor-navigation.firebasestorage.app",
    messagingSenderId: "337611458433",
    appId: "1:337611458433:web:68f3374704f46295974a80"
  };

  let db = null;
  let auth = null;

  function configured() {
    return !!FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.apiKey !== 'PASTE_ME';
  }

  function ensure() {
    if (!configured()) {
      throw new Error('Cloud sync not configured');
    }
    if (!db) {
      // Initialize Firebase if not already done
      if (!firebase.apps.length) {
        firebase.initializeApp(FIREBASE_CONFIG);
      }
      db = firebase.firestore();
      auth = firebase.auth();
    }
    return db;
  }

  function genCode(len = 6) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < len; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  }

  function norm(code) {
    return String(code || '').toUpperCase().trim();
  }

  // Save dataset to cloud
  async function push(dataset, existingCode) {
    const database = ensure();
    const code = norm(existingCode) || genCode();
    await database.collection('buildings').doc(code).set({
      dataset: dataset,
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
    return code;
  }

  // Load dataset from cloud
  async function pull(code) {
    try {
      const database = ensure();
      const snap = await database.collection('buildings').doc(norm(code)).get();
      if (snap.exists) {
        return snap.data().dataset || snap.data();
      }
      return null;
    } catch (e) {
      console.error('Pull failed:', e);
      return null;
    }
  }

  // Watch for changes
  function watch(code, cb) {
    const database = ensure();
    return database.collection('buildings').doc(norm(code)).onSnapshot((snap) => {
      if (snap.exists) {
        cb(snap.data().dataset || snap.data());
      }
    });
  }

  // List all buildings
  async function listBuildings() {
    try {
      const database = ensure();
      const snap = await database.collection('buildings').orderBy('createdAt', 'desc').get();
      const buildings = [];
      snap.forEach(doc => {
        const data = doc.data();
        const dataset = data.dataset || data;
        buildings.push({
          code: doc.id,
          name: dataset?.floors?.[0]?.name || dataset?.metadata?.name || 'Unnamed Building',
          createdAt: data.createdAt?.toDate?.() || null
        });
      });
      return buildings;
    } catch (e) {
      console.error('List buildings failed:', e);
      return [];
    }
  }

  // Auth functions
  async function getAuth() {
    ensure();
    return auth;
  }

  async function getCurrentUser() {
    const auth = await getAuth();
    return auth.currentUser;
  }

  async function isAuthenticated() {
    const user = await getCurrentUser();
    return !!user;
  }

  async function signIn(email, password) {
    try {
      await auth.signInWithEmailAndPassword(email, password);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async function signInWithGoogle() {
    try {
      const provider = new firebase.auth.GoogleAuthProvider();
      await auth.signInWithPopup(provider);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async function signOut() {
    await auth.signOut();
  }

  return { push, pull, watch, listBuildings, configured, getAuth, getCurrentUser, isAuthenticated, signIn, signInWithGoogle, signOut };
})();

// Make available globally
window.WPCloud = WPCloud;