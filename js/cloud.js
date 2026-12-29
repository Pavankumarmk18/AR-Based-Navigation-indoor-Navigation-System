/* ===================================================================
   cloud.js — Firebase sync for Waypoint dataset.
   - Metadata + nodes/edges → Firestore (small, fast)
   - Floor imageData (base64) → Firebase Storage (handles large files)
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

  let _db = null, _storage = null;

  function configured() {
    return !!FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.apiKey !== 'PASTE_ME';
  }

  function ensure() {
    if (!configured()) throw new Error('Cloud sync not configured');
    if (!_db) {
      if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
      _db = firebase.firestore();
      _storage = firebase.storage();
    }
    return { db: _db, storage: _storage };
  }

  function genCode(len = 6) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < len; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  }

  function norm(code) { return String(code || '').toUpperCase().trim(); }

  // Upload a single floor image to Storage, return download URL
  async function uploadFloorImage(code, floorId, dataUrl) {
    const { storage } = ensure();
    const ref = storage.ref(`buildings/${code}/floors/${floorId}.jpg`);
    await ref.putString(dataUrl, 'data_url');
    return await ref.getDownloadURL();
  }

  // Download a floor image URL from Storage
  async function getFloorImageUrl(code, floorId) {
    try {
      const { storage } = ensure();
      const ref = storage.ref(`buildings/${code}/floors/${floorId}.jpg`);
      return await ref.getDownloadURL();
    } catch (e) {
      return null; // image not in storage
    }
  }

  // Save dataset to cloud
  async function push(dataset, existingCode) {
    const { db } = ensure();
    const code = norm(existingCode) || genCode();

    // Upload floor images to Storage, strip imageData from Firestore payload
    const floorsClean = [];
    for (const floor of (dataset.floors || [])) {
      const f = Object.assign({}, floor);
      if (f.imageData && f.imageData.startsWith('data:')) {
        try {
          f.imageData = await uploadFloorImage(code, f.id, f.imageData);
        } catch (e) {
          console.warn('Image upload failed for floor', f.id, e);
          delete f.imageData;
        }
      }
      floorsClean.push(f);
    }

    // Store flat fields — avoids Firestore nested-entity errors
    await db.collection('buildings').doc(code).set({
      floors: floorsClean,
      nodes: dataset.nodes || [],
      edges: dataset.edges || [],
      vertical_connections: dataset.vertical_connections || [],
      meta: dataset.meta || {},
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    return code;
  }

  // Fetch a Storage image URL and convert to base64 dataURL so canvas can draw it
  async function storageUrlToDataUrl(url) {
    try {
      // Try fetch first (works if CORS is configured)
      const resp = await fetch(url);
      if (!resp.ok) throw new Error('fetch failed');
      const blob = await resp.blob();
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch (e) {
      // Fallback: return URL as-is; canvas will try to draw it directly
      // (works when page is served from same Firebase Hosting domain)
      return url;
    }
  }

  // Load dataset from cloud
  async function pull(code) {
    try {
      const { db } = ensure();
      const snap = await db.collection('buildings').doc(norm(code)).get();
      if (!snap.exists) return null;
      const data = snap.data();

      // Support both old format { dataset: {...} } and new flat format
      let floors, nodes, edges, vertical_connections, meta;
      if (data.dataset) {
        // old nested format
        floors               = data.dataset.floors              || [];
        nodes                = data.dataset.nodes               || [];
        edges                = data.dataset.edges               || [];
        vertical_connections = data.dataset.vertical_connections|| [];
        meta                 = data.dataset.meta                || {};
      } else {
        floors               = data.floors               || [];
        nodes                = data.nodes                || [];
        edges                = data.edges                || [];
        vertical_connections = data.vertical_connections || [];
        meta                 = data.meta                 || {};
      }

      // Convert Storage HTTP URLs back to base64 so canvas drawImage works
      for (const floor of floors) {
        if (floor.imageData && floor.imageData.startsWith('http')) {
          floor.imageData = await storageUrlToDataUrl(floor.imageData);
        }
      }

      return { meta, floors, nodes, edges, vertical_connections };
    } catch (e) {
      console.error('Pull failed:', e);
      return null;
    }
  }

  // List all buildings
  async function listBuildings() {
    try {
      const { db } = ensure();
      const snap = await db.collection('buildings').get();
      const buildings = [];
      snap.forEach(doc => {
        const data = doc.data();
        // support both old { dataset: {...} } and new flat format
        const floors = data.floors || data.dataset?.floors || [];
        buildings.push({
          code: doc.id,
          name: floors[0]?.name || 'Unnamed Building',
          createdAt: data.createdAt?.toDate?.() || null
        });
      });
      buildings.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      return buildings;
    } catch (e) {
      console.error('List buildings failed:', e.code, e.message);
      return [];
    }
  }

  async function signIn(email, password) {
    ensure();
    try {
      await firebase.auth().signInWithEmailAndPassword(email, password);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  async function signOut() {
    ensure();
    await firebase.auth().signOut();
  }

  return { push, pull, listBuildings, configured, signIn, signOut };
})();

window.WPCloud = WPCloud;
