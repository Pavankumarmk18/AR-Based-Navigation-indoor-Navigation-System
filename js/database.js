// js/database.js - dataset loader

async function loadProjectDataset() {
  const cloud = window.WPCloud || { configured: () => false, pull: async () => null };

  // Phase 0: cloud (Firestore), if this device has a synced Building Code
  const cloudCode = localStorage.getItem('wp_building_code');
  if (cloudCode && cloud.configured()) {
    try {
      const data = await cloud.pull(cloudCode);
      if (data) return data;
    } catch (e) {
      console.warn('Cloud fetch failed, falling back:', e.message);
    }
  }

  // Phase 1: fetch dataset.json from server
  try {
    const response = await fetch('dataset.json');
    if (response.ok) return response.json();
  } catch (e) {
    console.warn('Server fetch failed, trying local fallbacks...');
  }

  // Phase 2: localStorage (saved by Admin export or JSON import)
  const localData = localStorage.getItem('nav_dataset');
  if (localData) return JSON.parse(localData);

  // Phase 3: hardcoded js/dataset.js fallback
  if (window.MAP_DATASET) return window.MAP_DATASET;

  return null;
}

async function syncDatasetToDB() {
  const floors = await WPDB.Floors.all();
  if (floors.length > 0) return;
  const data = await loadProjectDataset();
  if (data) await WPDB.importAll(data, { replace: false });
}

window.loadProjectDataset = loadProjectDataset;
window.syncDatasetToDB = syncDatasetToDB;
