/* ===================================================================
   db.js — tiny promise-based IndexedDB wrapper.
   Everything the app knows about a campus (floors, nodes, edges, vertical_connections)
   lives here, in the browser, on-device. No server required.

   Schema
   ------
   floors: { id, name, imageData (dataURL or relative path),
             widthPx, heightPx, pxPerMeter, northOffsetDeg, createdAt }
   nodes:  { id, floorId, x, y, label, type }   // type: room|junction|entrance|stairs|lift
   edges:  { id, floorId, aId, bId, distanceM }
   vertical_connections: { connection_type, floor_from, floor_to, x, y, source_id, target_id }
=================================================================== */

const WPDB = (() => {
  const DB_NAME = 'waypoint-ar-db';
  const DB_VERSION = 2;  // Incremented to add vertical_connections store
  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('floors')) {
          db.createObjectStore('floors', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('nodes')) {
          const s = db.createObjectStore('nodes', { keyPath: 'id' });
          s.createIndex('floorId', 'floorId', { unique: false });
        }
        if (!db.objectStoreNames.contains('edges')) {
          const s = db.createObjectStore('edges', { keyPath: 'id' });
          s.createIndex('floorId', 'floorId', { unique: false });
        }
        if (!db.objectStoreNames.contains('vertical_connections')) {
          const s = db.createObjectStore('vertical_connections', { keyPath: 'id' });
          s.createIndex('floor_from', 'floor_from', { unique: false });
          s.createIndex('floor_to', 'floor_to', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  function tx(storeName, mode) {
    return open().then(db => db.transaction(storeName, mode).objectStore(storeName));
  }

  function uid(prefix) {
    return prefix + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  }

  function reqToPromise(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function getAll(storeName, indexName, key) {
    return tx(storeName, 'readonly').then(store => {
      const source = indexName ? store.index(indexName) : store;
      const req = key !== undefined ? source.getAll(key) : source.getAll();
      return reqToPromise(req);
    });
  }

  function put(storeName, value) {
    return tx(storeName, 'readwrite').then(store => reqToPromise(store.put(value)));
  }

  function del(storeName, id) {
    return tx(storeName, 'readwrite').then(store => reqToPromise(store.delete(id)));
  }

  // ---------- Floors ----------
  const Floors = {
    all: () => getAll('floors'),
    get: (id) => tx('floors', 'readonly').then(s => reqToPromise(s.get(id))),
    create: (data) => {
      const floor = Object.assign({
        id: uid('floor'),
        pxPerMeter: null,
        northOffsetDeg: 0,
        createdAt: Date.now()
      }, data);
      return put('floors', floor).then(() => floor);
    },
    update: (floor) => put('floors', floor),
    remove: async (id) => {
      const nodes = await Nodes.byFloor(id);
      for (const n of nodes) await Nodes.remove(n.id);
      return del('floors', id);
    }
  };

  // ---------- Nodes ----------
  const Nodes = {
    byFloor: (floorId) => getAll('nodes', 'floorId', floorId),
    create: (data) => {
      const node = Object.assign({ id: uid('node'), type: 'room' }, data);
      return put('nodes', node).then(() => node);
    },
    update: (node) => put('nodes', node),
    remove: async (id) => {
      const edges = await getAll('edges');
      const dead = edges.filter(e => e.aId === id || e.bId === id);
      for (const e of dead) await del('edges', e.id);
      return del('nodes', id);
    },
    get: (id) => tx('nodes', 'readonly').then(s => reqToPromise(s.get(id)))
  };

  // ---------- Edges ----------
  const Edges = {
    byFloor: (floorId) => getAll('edges', 'floorId', floorId),
    create: (data) => {
      const edge = Object.assign({ id: uid('edge') }, data);
      return put('edges', edge).then(() => edge);
    },
    remove: (id) => del('edges', id)
  };

  // ---------- Vertical Connections ----------
  const VerticalConnections = {
    all: () => getAll('vertical_connections'),
    byFloorFrom: (floorId) => getAll('vertical_connections', 'floor_from', floorId),
    byFloorTo: (floorId) => getAll('vertical_connections', 'floor_to', floorId),
    create: (data) => {
      const vc = Object.assign({ id: uid('vc') }, data);
      return put('vertical_connections', vc).then(() => vc);
    },
    remove: (id) => del('vertical_connections', id),
    clear: async () => {
      const all = await getAll('vertical_connections');
      for (const vc of all) await del('vertical_connections', vc.id);
    }
  };

  // ---------- Export / Import (this is the "dataset file") ----------
  async function exportAll() {
    const [floors, nodes, edges, vertical_connections] = await Promise.all([
      getAll('floors'), getAll('nodes'), getAll('edges'), getAll('vertical_connections')
    ]);
    return {
      meta: { app: 'waypoint-ar', version: 1, exportedAt: new Date().toISOString() },
      floors, nodes, edges, vertical_connections
    };
  }

  async function importAll(json, { replace = false } = {}) {
    if (!json) {
      throw new Error('Empty or invalid JSON file');
    }

    // Auto-detect format: array of floors or object format
    let floors = [];
    if (Array.isArray(json.floors)) {
      floors = json.floors;
    } else if (json.building_id && json.spatial_nodes) {
      // Old blueprint format - convert to new format
      const floorIds = [...new Set(json.spatial_nodes.map(n => n.floor || n.floorId))];
      floors = floorIds.map(floorId => ({
        id: floorId,
        name: floorId.replace('_F', ' Floor '),
        imageData: 'sample-data/sample-floor.svg',
        widthPx: 900,
        heightPx: 600,
        pxPerMeter: 30,
        northOffsetDeg: 0,
        createdAt: Date.now()
      }));
      // Convert nodes
      const nodeMap = {};
      for (const n of json.spatial_nodes) {
        const nodeId = n.id.split('_').pop();
        nodeMap[floorId + '_' + nodeId] = {
          id: nodeId,
          floorId: n.floor || n.floorId,
          x: n.centroid ? n.centroid[0] : n.x,
          y: n.centroid ? n.centroid[1] : n.y,
          label: n.label || nodeId,
          type: n.type || 'room'
        };
      }
      json.nodes = Object.values(nodeMap);
      json.edges = json.spatial_edges ? json.spatial_edges.map(e => ({
        id: e.id,
        floorId: e.floor || e.floorId,
        aId: (e.source || e.aId).split('_').pop(),
        bId: (e.target || e.bId).split('_').pop(),
        distanceM: e.distance || e.distanceM || 5.0,
        connection_type: null
      })) : [];
    }

    if (floors.length === 0) {
      throw new Error('No floors found in dataset. Expected "floors" array.');
    }

    const db = await open();

    if (replace) {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(['floors','nodes','edges'], 'readwrite');
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
        const clearReqs = [
          tx.objectStore('floors').clear(),
          tx.objectStore('nodes').clear(),
          tx.objectStore('edges').clear()
        ];
      });
    }

    // Save floors (with imageData) in one transaction
    await new Promise((resolve, reject) => {
      const tx = db.transaction('floors', 'readwrite');
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      const store = tx.objectStore('floors');
      for (const f of floors) store.put(f);
    });

    // Save nodes in one transaction
    await new Promise((resolve, reject) => {
      const tx = db.transaction('nodes', 'readwrite');
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      const store = tx.objectStore('nodes');
      for (const n of (json.nodes || [])) store.put(n);
    });

    // Save edges in one transaction
    await new Promise((resolve, reject) => {
      const tx = db.transaction('edges', 'readwrite');
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      const store = tx.objectStore('edges');
      for (const e of (json.edges || [])) store.put(e);
    });

    // Handle vertical connections if present - store in IndexedDB
    if (json.vertical_connections && Array.isArray(json.vertical_connections)) {
      for (const vc of json.vertical_connections) {
        const vcData = Object.assign({ id: uid('vc') }, vc);
        await put('vertical_connections', vcData);
      }
    }

    return true;
  }

  async function loadSample() {
    const res = await fetch('sample-data/sample-graph.json');
    const json = await res.json();
    await importAll(json, { replace: false });
    return json;
  }

  return { Floors, Nodes, Edges, VerticalConnections, exportAll, importAll, loadSample, uid };
})();
