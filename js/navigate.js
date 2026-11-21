// navigate.js - Route planning with Firebase Cloud support
// Uses WPCloud from cloud.js (loaded as module in HTML)

// Check if WPCloud is available globally
const WPCloud = window.WPCloud || {
  configured: () => false,
  pull: async () => null,
  push: async () => null,
  listBuildings: async () => []
};

// syncDatasetToDB is defined in database.js, check if available globally
const syncDatasetToDB = window.syncDatasetToDB || (async () => {
  const floors = await WPDB.Floors.all();
  if (floors.length > 0) return;
  const data = await loadProjectDataset();
  if (data) await WPDB.importAll(data);
});

// Fallback loadProjectDataset
async function loadProjectDataset() {
  const cloudCode = localStorage.getItem('wp_building_code');
  if (cloudCode && WPCloud.configured()) {
    try {
      const data = await WPCloud.pull(cloudCode);
      if (data) return data;
    } catch (e) { /* fall through */ }
  }
  try {
    const response = await fetch('dataset.json');
    if (response.ok) return response.json();
  } catch (e) { /* fall through */ }
  const localData = localStorage.getItem('nav_dataset');
  if (localData) return JSON.parse(localData);
  if (window.MAP_DATASET) return window.MAP_DATASET;
  return null;
}

(() => {
  const els = {
    emptyState: document.getElementById('emptyState'),
    planner: document.getElementById('planner'),
    floorSelect: document.getElementById('floorSelect'),
    startSelect: document.getElementById('startSelect'),
    destSelect: document.getElementById('destSelect'),
    btnFindRoute: document.getElementById('btnFindRoute'),
    btnScanStart: document.getElementById('btnScanStart'),
    routeCard: document.getElementById('routeCard'),
    routeTitle: document.getElementById('routeTitle'),
    routeMeta: document.getElementById('routeMeta'),
    mapCanvas: document.getElementById('mapCanvas'),
    stepsList: document.getElementById('stepsList'),
    btnStartAR: document.getElementById('btnStartAR'),
    qrModal: document.getElementById('qrModal'),
    qrVideo: document.getElementById('qrVideo'),
    qrCanvas: document.getElementById('qrCanvas'),
    btnCancelScan: document.getElementById('btnCancelScan'),
    floorPlanPreview: document.getElementById('floorPlanPreviewNav'),
    cloudBuildingSelect: document.getElementById('cloudBuildingSelect'),
    cloudCodeInput: document.getElementById('cloudCodeInput'),
    btnCloudLoadNav: document.getElementById('btnCloudLoadNav'),
    cloudStatusNav: document.getElementById('cloudStatusNav'),
  };

  let floors = [], currentFloor = null, floorImage = null, nodes = [], edges = [];
  let lastResult = null;
  let currentFloorImgPath = '';

  let scanStream = null, scanRAF = null;

  // Cloud building selection
  async function loadCloudBuildings() {
    if (!els.cloudBuildingSelect) return;
    els.cloudBuildingSelect.innerHTML = '<option>— Loading buildings… —</option>';
    try {
      if (!WPCloud.configured()) {
        els.cloudBuildingSelect.innerHTML = '<option>Firebase not configured</option>';
        return;
      }
      const buildings = await WPCloud.listBuildings();
      els.cloudBuildingSelect.innerHTML = buildings.map(b =>
        `<option value="${b.code}">${b.name} (${b.code})</option>`
      ).join('') || '<option>No buildings found</option>';
    } catch (e) {
      console.warn('Could not load buildings:', e);
      els.cloudBuildingSelect.innerHTML = '<option>Load failed</option>';
    }
  }

  async function init() {
    await syncDatasetToDB();
    floors = await WPDB.Floors.all();
    if (!floors.length) {
      els.emptyState.style.display = 'block';
      return;
    }
    els.planner.style.display = 'block';
    els.floorSelect.innerHTML = floors.map(f => `<option value="${f.id}">${f.name}</option>`).join('');
    await loadFloor(floors[0].id);
    await loadCloudBuildings();
  }

  async function loadFloor(id) {
    currentFloor = floors.find(f => f.id === id) || await WPDB.Floors.get(id);
    if (!currentFloor) return;

    nodes = await WPDB.Nodes.byFloor(currentFloor.id);
    edges = await WPDB.Edges.byFloor(currentFloor.id);

    const opts = nodes.slice().sort((a, b) => a.label.localeCompare(b.label))
      .map(n => `<option value="${n.id}">${n.label}</option>`).join('');
    els.startSelect.innerHTML = opts;
    els.destSelect.innerHTML = opts;
    if (nodes.length > 1) els.destSelect.selectedIndex = 1;

    // Resolve relative image paths
    let imgPath = currentFloor.imageData || '';
    if (imgPath && !imgPath.startsWith('http') && !imgPath.startsWith('data:')) {
      imgPath = window.location.pathname.startsWith('/')
        ? '/' + imgPath
        : imgPath;
    }

    floorImage = new Image();
    floorImage.src = imgPath;
    floorImage.onload = () => {
      console.log("Floor image loaded:", imgPath);
    };
    floorImage.onerror = (e) => {
      console.warn("Failed to load floor image:", imgPath);
    };

    currentFloorImgPath = imgPath;

    // Show floor plan preview with fallback
    if (els.floorPlanPreview) {
      els.floorPlanPreview.src = imgPath || '';
      els.floorPlanPreview.alt = currentFloor.name;
    }

    els.routeCard.style.display = 'none';
  }

  els.floorSelect.addEventListener('change', () => loadFloor(els.floorSelect.value));

  els.btnFindRoute.addEventListener('click', () => {
    const startId = els.startSelect.value, destId = els.destSelect.value;
    if (!startId || !destId) return;
    if (startId === destId) { alert('Pick two different points.'); return; }

    const result = WPPath.dijkstra(nodes, edges, startId, destId);
    if (!result) { alert('No walkable path—check connections in Admin.'); return; }

    const pathNodes = result.path.map(id => Object.assign({ __pxPerMeter: currentFloor.pxPerMeter || 1 }, nodes.find(n => n.id === id)));
    const steps = WPPath.buildSteps(pathNodes, currentFloor.northOffsetDeg || 0);
    lastResult = { pathNodes, steps, distanceM: result.distanceM };
    renderRoute();
  });

  function renderRoute() {
    const { pathNodes, steps, distanceM } = lastResult;
    els.routeCard.style.display = 'block';
    els.routeTitle.textContent = `${pathNodes[0].label} → ${pathNodes[pathNodes.length - 1].label}`;
    const minutes = Math.max(1, Math.round(distanceM / 1.2 / 60));
    els.routeMeta.textContent = `${distanceM.toFixed(0)} m · ~${minutes} min walk`;

    if (els.floorPlanPreview && currentFloorImgPath) {
      els.floorPlanPreview.src = currentFloorImgPath;
      els.floorPlanPreview.alt = currentFloor.name;
    }

    drawMap(pathNodes);

    els.stepsList.innerHTML = steps.map((s, i) => `
      <div class="list-row">
        <span>${i + 1}. ${s.instruction}</span>
        <span class="mono muted">${s.distM.toFixed(0)} m</span>
      </div>`).join('') + `
      <div class="list-row"><span>🏁 Arrive at ${pathNodes[pathNodes.length - 1].label}</span><span></span></div>`;
  }

  function drawMap(pathNodes) {
    const canvas = els.mapCanvas;
    const draw = () => {
      canvas.width = currentFloor.widthPx; canvas.height = currentFloor.heightPx;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Fallback grid background
      ctx.fillStyle = '#f8f9fa';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (floorImage && floorImage.complete) {
        ctx.drawImage(floorImage, 0, 0, canvas.width, canvas.height);
      }

      ctx.strokeStyle = 'rgba(74,81,99,.25)';
      ctx.lineWidth = Math.max(1, canvas.width * 0.0015);
      edges.forEach(e => {
        const a = nodes.find(n => n.id === e.aId), b = nodes.find(n => n.id === e.bId);
        if (!a || !b) return;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      });

      ctx.strokeStyle = '#FFB800';
      ctx.lineWidth = Math.max(3, canvas.width * 0.005);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pathNodes.forEach((n, i) => i === 0 ? ctx.moveTo(n.x, n.y) : ctx.lineTo(n.x, n.y));
      ctx.stroke();

      const r = Math.max(9, canvas.width * 0.012);
      pathNodes.forEach((n, i) => {
        ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fillStyle = i === 0 ? '#21A179' : (i === pathNodes.length - 1 ? '#E24C4C' : '#0E1420');
        ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
      });
    };
    if (floorImage.complete) draw(); else floorImage.onload = draw;
  }

  els.btnStartAR.addEventListener('click', () => {
    if (!lastResult) return;
    sessionStorage.setItem('wp_route', JSON.stringify({
      floorId: currentFloor.id,
      northOffsetDeg: currentFloor.northOffsetDeg || 0,
      pxPerMeter: currentFloor.pxPerMeter || 1,
      pathNodes: lastResult.pathNodes,
      steps: lastResult.steps,
      distanceM: lastResult.distanceM
    }));
    location.href = 'ar.html';
  });

  // Cloud building load
  if (els.btnCloudLoadNav) {
    els.btnCloudLoadNav.addEventListener('click', async () => {
      const code = els.cloudCodeInput.value.trim();
      if (!code) return;

      if (!WPCloud.configured()) {
        els.cloudStatusNav.textContent = 'Firebase not configured';
        return;
      }

      els.cloudStatusNav.textContent = 'Loading…';
      try {
        const data = await WPCloud.pull(code);
        if (!data) {
          els.cloudStatusNav.textContent = 'No building found with that code.';
          return;
        }
        await WPDB.importAll(data, { replace: true });
        localStorage.setItem('wp_building_code', code.toUpperCase());
        els.cloudStatusNav.textContent = `Loaded building ${code.toUpperCase()}.`;
        await init();
      } catch (e) {
        els.cloudStatusNav.textContent = 'Error: ' + e.message;
      }
    });
  }

  // QR scan to set start
  els.btnScanStart.addEventListener('click', async () => {
    if (typeof jsQR === 'undefined') {
      alert('QR library loaded. Please wait...');
      return;
    }
    els.qrModal.style.display = 'flex';
    try {
      scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      els.qrVideo.srcObject = scanStream;
      await els.qrVideo.play();
      scanLoop();
    } catch (e) {
      alert('Camera access failed: ' + e.message);
      closeScan();
    }
  });
  els.btnCancelScan.addEventListener('click', closeScan);

  function scanLoop() {
    const v = els.qrVideo, c = els.qrCanvas;
    if (v.readyState === v.HAVE_ENOUGH_DATA) {
      c.width = v.videoWidth; c.height = v.videoHeight;
      const ctx = c.getContext('2d');
      ctx.drawImage(v, 0, 0, c.width, c.height);
      const img = ctx.getImageData(0, 0, c.width, c.height);
      const code = jsQR(img.data, img.width, img.height);
      if (code) {
        try {
          const payload = JSON.parse(code.data);
          if (payload && payload.nodeId) { onScanned(payload); return; }
        } catch (e) { /* not our format */ }
      }
    }
    scanRAF = requestAnimationFrame(scanLoop);
  }

  async function onScanned(payload) {
    closeScan();
    if (payload.floorId !== currentFloor.id) {
      els.floorSelect.value = payload.floorId;
      await loadFloor(payload.floorId);
    }
    const opt = [...els.startSelect.options].find(o => o.value === payload.nodeId);
    if (opt) els.startSelect.value = payload.nodeId;
  }

  function closeScan() {
    els.qrModal.style.display = 'none';
    if (scanRAF) cancelAnimationFrame(scanRAF);
    if (scanStream) scanStream.getTracks().forEach(t => t.stop());
    scanStream = null;
  }

  // Auto-load cloud buildings on selection change
  if (els.cloudBuildingSelect) {
    els.cloudBuildingSelect.addEventListener('change', async () => {
      const code = els.cloudBuildingSelect.value;
      if (!code) return;

      els.cloudStatusNav.textContent = 'Loading…';
      try {
        const data = await WPCloud.pull(code);
        if (!data) {
          els.cloudStatusNav.textContent = 'No building found.';
          return;
        }
        await WPDB.importAll(data, { replace: true });
        localStorage.setItem('wp_building_code', code);
        els.cloudStatusNav.textContent = `Loaded ${code}`;
        await init();
      } catch (e) {
        els.cloudStatusNav.textContent = 'Error: ' + e.message;
      }
    });
  }

  init();
})();