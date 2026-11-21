// js/database.js - dataset loader with authentication support

// WPCloud module reference (loaded via ES modules)
let WPCloud = null;

// Initialize WPCloud reference when module loads
import('./cloud.js').then(module => {
  WPCloud = module.WPCloud;
  console.log('WPCloud module loaded:', typeof WPCloud !== 'undefined');
}).catch(e => {
  console.warn('WPCloud module load failed, using fallback:', e);
  WPCloud = {
    configured: () => false,
    pull: async () => null,
    push: async () => null,
    listBuildings: async () => []
  };
});

// Fallback if import hasn't completed yet
const getWPCloud = () => WPCloud || window.WPCloud || {
  configured: () => false,
  pull: async () => null,
  push: async () => null,
  listBuildings: async () => []
};

async function loadProjectDataset() {
  const cloud = getWPCloud();
  
  // Phase 0: cloud (Firestore), if this device has a synced Building Code
  const cloudCode = localStorage.getItem('wp_building_code');
  if (cloudCode && cloud.configured()) {
    try {
      const data = await cloud.pull(cloudCode);
      if (data) {
        console.log("Loaded from cloud (Building Code " + cloudCode + ")");
        return data;
      }
    } catch (e) {
      console.warn("Cloud fetch failed, falling back:", e.message);
    }
  }

  // Phase 1: fetch from server
  try {
    const response = await fetch('dataset.json');
    if (response.ok) {
      const data = await response.json();
      console.log("Loaded directly from live server dataset.json");
      return data;
    }
  } catch (e) {
    console.warn("Server fetch blocked or failed. Switching to local fallbacks...");
  }

  // Phase 2: localStorage (saved by Admin export)
  const localData = localStorage.getItem('nav_dataset');
  if (localData) {
    console.log("Loaded from local browser storage updates");
    return JSON.parse(localData);
  }

  // Phase 3: hardcoded js/dataset.js fallback
  if (window.MAP_DATASET) {
    console.log("Loaded via hardcoded js/dataset.js fallback allocation");
    return window.MAP_DATASET;
  }

  console.error("Critical error: No dataset could be found anywhere.");
  return null;
}

async function syncDatasetToDB() {
  const floors = await WPDB.Floors.all();
  if (floors.length > 0) return;
  const data = await loadProjectDataset();
  if (data) {
    await WPDB.importAll(data, { replace: false });
    console.log("Dataset imported into IndexedDB.");
  }
}

// Export for external use
export { loadProjectDataset, syncDatasetToDB };
