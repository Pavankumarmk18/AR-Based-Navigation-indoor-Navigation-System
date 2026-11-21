// import-validator.js - Robust JSON validation and conversion

/**
 * Validates and normalizes imported dataset
 * Handles format: { floors: [...], nodes: [...], edges: [...] }
 * Also handles legacy: { spatial_nodes: [...], spatial_edges: [...], floors: {} }
 */

export function validateAndNormalizeDataset(data) {
  try {
    // 1. Basic validation
    if (!data || typeof data !== 'object') {
      throw new Error('Invalid JSON structure - expected an object');
    }

    // 2. Check for required fields
    let normalized = { ...data };

    // Handle legacy format conversion
    if (data.spatial_nodes && data.spatial_edges) {
      console.log('Detected legacy format - converting...');
      normalized = convertLegacyFormat(data);
    }

    // 3. Validate floors
    if (!Array.isArray(normalized.floors)) {
      if (normalized.floors && typeof normalized.floors === 'object') {
        // Convert floors object to array
        const floorKeys = Object.keys(normalized.floors);
        normalized.floors = Array.from({ length: Math.max(...floorKeys.map(k => parseInt(k.replace('F', '')) || 0)) + 1 }, (_, i) => ({
          id: `F${i}`,
          name: `Floor ${i}`,
          imageData: 'sample-data/sample-floor.svg',
          widthPx: 900,
          heightPx: 600,
          pxPerMeter: 30,
          northOffsetDeg: 0,
          createdAt: Date.now()
        }));
      } else {
        normalized.floors = [];
      }
    }

    // 4. Validate nodes
    if (!Array.isArray(normalized.nodes)) {
      if (normalized.spatial_nodes && Array.isArray(normalized.spatial_nodes)) {
        normalized.nodes = normalized.spatial_nodes.map(n => ({
          id: n.id,
          floorId: n.floor || n.floorId || 'F0',
          x: n.centroid ? n.centroid[0] : n.x,
          y: n.centroid ? n.centroid[1] : n.y,
          label: n.label || `Node ${n.id}`,
          type: n.type || 'room'
        }));
      } else {
        normalized.nodes = [];
      }
    }

    // 5. Validate edges
    if (!Array.isArray(normalized.edges)) {
      if (normalized.spatial_edges && Array.isArray(normalized.spatial_edges)) {
        normalized.edges = normalized.spatial_edges.map(e => ({
          id: e.id,
          floorId: e.floor || e.floorId || 'F0',
          aId: (e.source || e.aId || '').replace('_F0', '').replace('_F1', '').replace('_F2', ''),
          bId: (e.target || e.bId || '').replace('_F0', '').replace('_F1', '').replace('_F2', ''),
          distanceM: e.distance || e.distanceM || 5.0,
          connection_type: null
        }));
      } else {
        normalized.edges = [];
      }
    }

    // 6. Add metadata if missing
    if (!normalized.meta) {
      normalized.meta = {
        app: 'waypoint-ar',
        version: 1,
        exportedAt: new Date().toISOString()
      };
    }

    // 7. Validate all items have required fields
    const errors = [];

    normalized.floors.forEach((floor, i) => {
      if (!floor.id || !floor.name) errors.push(`Floor ${i} missing id or name`);
    });

    normalized.nodes.forEach((node, i) => {
      if (!node.id || !node.floorId) errors.push(`Node ${i} missing id or floorId`);
      if (typeof node.x !== 'number' || typeof node.y !== 'number') errors.push(`Node ${i} has invalid coordinates`);
    });

    normalized.edges.forEach((edge, i) => {
      if (!edge.id) errors.push(`Edge ${i} missing id`);
      if (!edge.aId || !edge.bId) errors.push(`Edge ${i} missing source/target`);
    });

    if (errors.length > 0) {
      console.warn('Validation warnings:', errors);
      // Throw only critical errors
      const critical = errors.filter(e => !e.includes('invalid coordinates'));
      if (critical.length > 0) {
        throw new Error('Validation errors: ' + critical.join('; '));
      }
    }

    return normalized;

  } catch (error) {
    console.error('Dataset validation failed:', error);
    throw new Error(`Invalid dataset file: ${error.message}`);
  }
}

/**
 * Converts legacy blueprint format to modern AR format
 */
function convertLegacyFormat(legacyData) {
  const floorMap = {};
  const floorIds = [...new Set([
    ...legacyData.spatial_nodes.map(n => n.floor || n.floorId),
    ...legacyData.spatial_edges.map(e => e.floor || e.floorId)
  ])];

  const floors = floorIds.map((id, i) => ({
    id: id,
    name: typeof id === 'string' ? id.replace('_F', ' Floor ') : `Floor ${i}`,
    imageData: 'sample-data/sample-floor.svg',
    widthPx: 900,
    heightPx: 600,
    pxPerMeter: 30,
    northOffsetDeg: 0,
    createdAt: Date.now()
  }));

  const nodes = (legacyData.spatial_nodes || []).map(n => ({
    id: n.id,
    floorId: n.floor || n.floorId || 'F0',
    x: n.centroid ? n.centroid[0] : n.x,
    y: n.centroid ? n.centroid[1] : n.y,
    label: n.label || n.name || `Node ${n.id}`,
    type: n.type || 'room'
  }));

  const edges = (legacyData.spatial_edges || []).map(e => ({
    id: e.id || `e_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
    floorId: e.floor || e.floorId || 'F0',
    aId: e.source || e.aId || '',
    bId: e.target || e.bId || '',
    distanceM: e.distance || e.distanceM || 5.0,
    connection_type: e.edge_type || null
  }));

  return {
    meta: {
      app: 'waypoint-ar',
      version: 1,
      exportedAt: new Date().toISOString()
    },
    floors,
    nodes,
    edges,
    vertical_connections: legacyData.vertical_connections || []
  };
}

// Export for global access
window.validateAndNormalizeDataset = validateAndNormalizeDataset;