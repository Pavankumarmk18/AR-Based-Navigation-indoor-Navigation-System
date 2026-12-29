/* navigate.js */
(() => {
  const els = {
    emptyState:          document.getElementById('emptyState'),
    planner:             document.getElementById('planner'),
    floorSelect:         document.getElementById('floorSelect'),
    startSelect:         document.getElementById('startSelect'),
    destSelect:          document.getElementById('destSelect'),
    btnFindRoute:        document.getElementById('btnFindRoute'),
    btnScanStart:        document.getElementById('btnScanStart'),
    routeCard:           document.getElementById('routeCard'),
    routeTitle:          document.getElementById('routeTitle'),
    routeMeta:           document.getElementById('routeMeta'),
    mapCanvas:           document.getElementById('mapCanvas'),
    stepsList:           document.getElementById('stepsList'),
    btnStartAR:          document.getElementById('btnStartAR'),
    qrModal:             document.getElementById('qrModal'),
    qrVideo:             document.getElementById('qrVideo'),
    qrCanvas:            document.getElementById('qrCanvas'),
    btnCancelScan:       document.getElementById('btnCancelScan'),
    floorPlanPreview:    null,
    cloudBuildingSelect: document.getElementById('cloudBuildingSelect'),
    cloudCodeInput:      document.getElementById('cloudCodeInput'),
    btnCloudLoadNav:     document.getElementById('btnCloudLoadNav'),
    cloudStatusNav:      document.getElementById('cloudStatusNav'),
    jsonImportFile:      document.getElementById('jsonImportFile'),
    jsonImportStatus:    document.getElementById('jsonImportStatus'),
  };

  let floors = [], currentFloor = null, floorImage = null, nodes = [], edges = [];
  let lastResult = null, currentFloorImgPath = '';
  let scanStream = null, scanRAF = null;

  // ── helpers ──────────────────────────────────────────────
  function cloud() { return window.WPCloud || null; }

  // ── cloud building list ───────────────────────────────────
  async function loadCloudBuildings() {
    const c = cloud();
    if (!c || !c.configured()) {
      els.cloudBuildingSelect.innerHTML = '<option value="">— Firebase not configured —</option>';
      return;
    }
    els.cloudBuildingSelect.innerHTML = '<option value="">— Loading… —</option>';
    try {
      const buildings = await c.listBuildings();
      if (!buildings.length) {
        els.cloudBuildingSelect.innerHTML = '<option value="">— No buildings saved yet —</option>';
        return;
      }
      els.cloudBuildingSelect.innerHTML =
        '<option value="">— Select a building —</option>' +
        buildings.map(b => `<option value="${b.code}">${b.name} (${b.code})</option>`).join('');
    } catch (e) {
      console.error('listBuildings failed:', e);
      els.cloudBuildingSelect.innerHTML = '<option value="">— Failed to load —</option>';
    }
  }

  // ── load a dataset into IndexedDB then refresh UI ─────────
  async function loadDataset(json) {
    await WPDB.importAll(json, { replace: true });
    await init();
  }

  // ── main init ─────────────────────────────────────────────
  async function init() {
    floors = await WPDB.Floors.all();

    // hide/show planner
    els.planner.style.display  = floors.length ? 'block' : 'none';
    els.emptyState.style.display = floors.length ? 'none'  : 'block';

    if (!floors.length) {
      await loadCloudBuildings();
      return;
    }

    els.floorSelect.innerHTML = floors.map(f =>
      `<option value="${f.id}">${f.name}</option>`).join('');
    await loadFloor(floors[0].id);
    await loadCloudBuildings();
  }

  // ── floor loader ──────────────────────────────────────────
  async function loadFloor(id) {
    currentFloor = floors.find(f => f.id === id) || await WPDB.Floors.get(id);
    if (!currentFloor) return;

    nodes = await WPDB.Nodes.byFloor(currentFloor.id);
    edges = await WPDB.Edges.byFloor(currentFloor.id);

    const opts = nodes.slice()
      .sort((a, b) => a.label.localeCompare(b.label))
      .map(n => `<option value="${n.id}">${n.label}</option>`).join('');
    els.startSelect.innerHTML = opts;
    els.destSelect.innerHTML  = opts;
    if (nodes.length > 1) els.destSelect.selectedIndex = 1;

    const imgSrc = currentFloor.imageData || '';
    currentFloorImgPath = imgSrc;

    if (els.floorPlanPreview) {
      els.floorPlanPreview.src = imgSrc;
      els.floorPlanPreview.alt = currentFloor.name;
      els.floorPlanPreview.style.display = imgSrc ? 'block' : 'none';
    }

    if (!imgSrc) {
      floorImage = null;
    } else {
      floorImage = new Image();
      if (imgSrc.startsWith('http')) floorImage.crossOrigin = 'anonymous';
      floorImage.src = imgSrc;
    }

    els.routeCard.style.display = 'none';
  }

  els.floorSelect.addEventListener('change', () => loadFloor(els.floorSelect.value));

  // ── find route ────────────────────────────────────────────
  els.btnFindRoute.addEventListener('click', () => {
    const startId = els.startSelect.value, destId = els.destSelect.value;
    if (!startId || !destId || startId === destId) {
      alert('Pick two different points.');
      return;
    }
    const result = WPPath.dijkstra(nodes, edges, startId, destId);
    if (!result) { alert('No walkable path — check connections in Admin.'); return; }

    const pathNodes = result.path.map(id =>
      Object.assign({ __pxPerMeter: currentFloor.pxPerMeter || 1 },
        nodes.find(n => n.id === id)));
    const steps = WPPath.buildSteps(pathNodes, currentFloor.northOffsetDeg || 0);
    lastResult = { pathNodes, steps, distanceM: result.distanceM };
    renderRoute();
  });

  function renderRoute() {
    const { pathNodes, steps, distanceM } = lastResult;
    els.routeCard.style.display = 'block';
    els.routeTitle.textContent = `${pathNodes[0].label} → ${pathNodes[pathNodes.length - 1].label}`;
    const mins = Math.max(1, Math.round(distanceM / 1.2 / 60));
    els.routeMeta.textContent = `${distanceM.toFixed(0)} m · ~${mins} min walk`;
    drawMap(pathNodes);
    els.stepsList.innerHTML = steps.map((s, i) =>
      `<div class="list-row"><span>${i + 1}. ${s.instruction}</span>
       <span class="mono muted">${s.distM.toFixed(0)} m</span></div>`
    ).join('') +
    `<div class="list-row"><span>🏁 Arrive at ${pathNodes[pathNodes.length - 1].label}</span><span></span></div>`;
  }

  function drawMap(pathNodes) {
    const canvas = els.mapCanvas;

    const draw = () => {
      canvas.width  = currentFloor.widthPx  || 900;
      canvas.height = currentFloor.heightPx || 600;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = '#f0f2f5';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (floorImage && floorImage.complete && floorImage.naturalWidth > 0) {
        ctx.drawImage(floorImage, 0, 0, canvas.width, canvas.height);
      } else {
        ctx.strokeStyle = '#dde1e7'; ctx.lineWidth = 1;
        for (let x = 0; x < canvas.width; x += 40) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,canvas.height); ctx.stroke(); }
        for (let y = 0; y < canvas.height; y += 40) { ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(canvas.width,y); ctx.stroke(); }
        ctx.fillStyle = '#99a'; ctx.font = '13px Inter,sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('Floor plan image not available', canvas.width/2, 20);
      }

      ctx.strokeStyle = 'rgba(74,81,99,.3)';
      ctx.lineWidth = Math.max(1, canvas.width * 0.0015);
      edges.forEach(e => {
        const a = nodes.find(n => n.id === e.aId), b = nodes.find(n => n.id === e.bId);
        if (!a || !b) return;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      });

      ctx.strokeStyle = '#FFB800';
      ctx.lineWidth = Math.max(3, canvas.width * 0.005);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      pathNodes.forEach((n, i) => i === 0 ? ctx.moveTo(n.x, n.y) : ctx.lineTo(n.x, n.y));
      ctx.stroke();

      const r = Math.max(9, canvas.width * 0.012);
      pathNodes.forEach((n, i) => {
        ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fillStyle = i === 0 ? '#21A179' : (i === pathNodes.length-1 ? '#E24C4C' : '#0E1420');
        ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
        ctx.fillStyle = '#0E1420';
        ctx.font = `bold ${Math.max(11,r)}px Inter,sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(n.label, n.x, n.y - r - 4);
      });
    };

    if (!floorImage) {
      draw();
    } else if (floorImage.complete) {
      draw();
    } else {
      floorImage.onload  = draw;
      floorImage.onerror = draw;
    }
  }

  // ── start AR ──────────────────────────────────────────────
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

  // ── cloud: dropdown select ────────────────────────────────
  els.cloudBuildingSelect.addEventListener('change', async () => {
    const code = els.cloudBuildingSelect.value;
    if (!code) return;
    els.cloudStatusNav.textContent = 'Loading…';
    try {
      const data = await cloud().pull(code);
      if (!data) { els.cloudStatusNav.textContent = 'No building found.'; return; }
      localStorage.setItem('wp_building_code', code);
      els.cloudStatusNav.textContent = `✓ Loaded ${code}`;
      await loadDataset(data);
    } catch (e) { els.cloudStatusNav.textContent = 'Error: ' + e.message; }
  });

  // ── cloud: manual code ────────────────────────────────────
  els.btnCloudLoadNav.addEventListener('click', async () => {
    const code = els.cloudCodeInput.value.trim().toUpperCase();
    if (!code) { els.cloudStatusNav.textContent = 'Enter a building code first.'; return; }
    const c = cloud();
    if (!c || !c.configured()) { els.cloudStatusNav.textContent = 'Firebase not configured.'; return; }
    els.cloudStatusNav.textContent = 'Loading…';
    try {
      const data = await c.pull(code);
      if (!data) { els.cloudStatusNav.textContent = 'No building found with that code.'; return; }
      localStorage.setItem('wp_building_code', code);
      els.cloudStatusNav.textContent = `✓ Loaded ${code}`;
      await loadDataset(data);
    } catch (e) { els.cloudStatusNav.textContent = 'Error: ' + e.message; }
  });

  // ── JSON file import ──────────────────────────────────────
  els.jsonImportFile.addEventListener('change', async () => {
    const file = els.jsonImportFile.files[0];
    if (!file) return;
    els.jsonImportStatus.textContent = 'Reading…';
    try {
      const json = JSON.parse(await file.text());
      els.jsonImportStatus.textContent = `✓ Loaded "${file.name}"`;
      await loadDataset(json);
    } catch (e) { els.jsonImportStatus.textContent = 'Error: ' + e.message; }
    els.jsonImportFile.value = '';
  });

  // ── QR scan ───────────────────────────────────────────────
  els.btnScanStart.addEventListener('click', async () => {
    els.qrModal.style.display = 'flex';
    try {
      scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      els.qrVideo.srcObject = scanStream;
      await els.qrVideo.play();
      scanLoop();
    } catch (e) { alert('Camera access failed: ' + e.message); closeScan(); }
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

  // ── boot ──────────────────────────────────────────────────
  window.addEventListener('load', init);
})();
