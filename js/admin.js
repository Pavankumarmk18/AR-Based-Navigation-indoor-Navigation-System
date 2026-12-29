/* ===================================================================
   admin.js — Admin panel for AR Indoor Navigation
   Complete implementation with all 6 sections:
   1. Floor management
   2. Calibration (scale + north)
   3. Node/edge editor (canvas)
   4. QR checkpoints
   5. Dataset import/export
   6. Cloud sync
=================================================================== */

(() => {
  const els = {
    topbar: document.querySelector('.topbar'),
    shell: document.querySelector('.shell'),
    floorSelect: document.getElementById('floorSelect'),
    btnAddFloor: document.getElementById('btnAddFloor'),
    newFloorName: document.getElementById('newFloorName'),
    newFloorImage: document.getElementById('newFloorImage'),
    btnDeleteFloor: document.getElementById('btnDeleteFloor'),
    btnLoadSample: document.getElementById('btnLoadSample'),
    calibCard: document.getElementById('calibCard'),
    btnCalibScale: document.getElementById('btnCalibScale'),
    calibMeters: document.getElementById('calibMeters'),
    btnSaveScale: document.getElementById('btnSaveScale'),
    scaleReadout: document.getElementById('scaleReadout'),
    northManual: document.getElementById('northManual'),
    btnCaptureNorth: document.getElementById('btnCaptureNorth'),
    northReadout: document.getElementById('northReadout'),
    editorArea: document.getElementById('editorArea'),
    canvas: document.getElementById('floorCanvas'),
    canvasWrap: document.querySelector('.canvas-wrap'),
    nodeCount: document.getElementById('nodeCount'),
    edgeCount: document.getElementById('edgeCount'),
    qrSheet: document.getElementById('qrSheet'),
    qrTemp: document.getElementById('qrTemp'),
    btnPrintQR: document.getElementById('btnPrintQR'),
    btnExport: document.getElementById('btnExport'),
    importFile: document.getElementById('importFile'),
    cloudCode: document.getElementById('cloudCode'),
    cloudStatus: document.getElementById('cloudStatus'),
    btnCloudSave: document.getElementById('btnCloudSave'),
    btnCloudLoad: document.getElementById('btnCloudLoad'),
    floorJsonImport: document.getElementById('floorJsonImport'),
    updateFloorImage: document.getElementById('updateFloorImage'),
    floorJsonStatus: document.getElementById('floorJsonStatus'),
    cloudBuildingPicker: document.getElementById('cloudBuildingPicker'),
    btnCloudPickerLoad: document.getElementById('btnCloudPickerLoad'),
    cloudPickerStatus: document.getElementById('cloudPickerStatus')
  };

  const ctx = els.canvas.getContext('2d');
  let currentFloor = null;
  let floorImage = null;
  let nodes = [];
  let edges = [];
  let mode = 'node';
  let edgeFirstNode = null;
  let calibPicking = false;
  let calibPoints = [];
  let dragNode = null;
  let dragMoved = false;

  const TYPE_COLOR = { room: '#2F6FED', junction: '#4A5163', entrance: '#21A179', stairs: '#FFB800', lift: '#FFB800' };

  // ==================== FLOOR LIST ====================
  async function refreshFloorList(selectId) {
    const floors = await WPDB.Floors.all();
    els.floorSelect.innerHTML = floors.length
      ? floors.map(f => `<option value="${f.id}">${f.name}</option>`).join('')
      : '<option value="">— none yet —</option>';
    if (selectId) els.floorSelect.value = selectId;
    if (els.floorSelect.value) await loadFloor(els.floorSelect.value);
    else {
      currentFloor = null;
      els.editorArea.style.display = 'none';
      els.calibCard.style.display = 'none';
    }
  }

  async function loadFloor(id) {
    currentFloor = await WPDB.Floors.get(id);
    if (!currentFloor) return;
    els.calibCard.style.display = 'block';
    els.editorArea.style.display = 'block';
    els.northManual.value = currentFloor.northOffsetDeg || 0;
    els.scaleReadout.textContent = currentFloor.pxPerMeter
      ? `Scale set: ${currentFloor.pxPerMeter.toFixed(1)} px = 1 metre`
      : 'No scale set — edges will default to 1 px = 1 unit.';
    els.northReadout.textContent = `North offset: ${Math.round(currentFloor.northOffsetDeg || 0)}° (image-up + offset = compass North)`;

    nodes = await WPDB.Nodes.byFloor(currentFloor.id);
    edges = await WPDB.Edges.byFloor(currentFloor.id);

    const imgSrc = currentFloor.imageData || '';
    if (!imgSrc) {
      els.canvas.width  = currentFloor.widthPx  || 900;
      els.canvas.height = currentFloor.heightPx || 600;
      floorImage = null;
      render();
      renderQrSheet();
      return;
    }

    floorImage = new Image();
    if (imgSrc.startsWith('http')) floorImage.crossOrigin = 'anonymous';
    const afterLoad = async () => {
      els.canvas.width  = currentFloor.widthPx  || floorImage.naturalWidth  || 900;
      els.canvas.height = currentFloor.heightPx || floorImage.naturalHeight || 600;
      render();
      renderQrSheet();
    };
    floorImage.onload  = afterLoad;
    floorImage.onerror = () => {
      console.warn('Image failed to load:', imgSrc);
      els.canvas.width  = currentFloor.widthPx  || 900;
      els.canvas.height = currentFloor.heightPx || 600;
      floorImage = null;
      render();
      renderQrSheet();
    };
    floorImage.src = imgSrc;
  }

  els.floorSelect.addEventListener('change', () => refreshFloorList(els.floorSelect.value));

  // ==================== RENDERING ====================
  function render() {
    ctx.clearRect(0, 0, els.canvas.width, els.canvas.height);

    if (floorImage && floorImage.complete && floorImage.naturalWidth > 0) {
      ctx.drawImage(floorImage, 0, 0, els.canvas.width, els.canvas.height);
    } else {
      ctx.fillStyle = '#f0f2f5';
      ctx.fillRect(0, 0, els.canvas.width, els.canvas.height);
      ctx.strokeStyle = '#dde1e7'; ctx.lineWidth = 1;
      for (let x = 0; x < els.canvas.width; x += 40) { ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x, els.canvas.height); ctx.stroke(); }
      for (let y = 0; y < els.canvas.height; y += 40) { ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(els.canvas.width, y); ctx.stroke(); }
    }

    ctx.lineWidth = Math.max(2, els.canvas.width * 0.0025);
    ctx.strokeStyle = '#2F6FED';
    edges.forEach(e => {
      const a = nodes.find(n => n.id === e.aId), b = nodes.find(n => n.id === e.bId);
      if (!a || !b) return;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    });

    if (calibPoints.length) {
      ctx.fillStyle = '#E24C4C';
      calibPoints.forEach(p => { ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, 7); ctx.fill(); });
      if (calibPoints.length === 2) {
        ctx.strokeStyle = '#E24C4C'; ctx.setLineDash([6, 6]);
        ctx.beginPath(); ctx.moveTo(calibPoints[0].x, calibPoints[0].y); ctx.lineTo(calibPoints[1].x, calibPoints[1].y); ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    const r = Math.max(8, els.canvas.width * 0.011);
    nodes.forEach(n => {
      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.fillStyle = TYPE_COLOR[n.type] || '#4A5163';
      ctx.fill();
      if (n.id === edgeFirstNode) { ctx.lineWidth = 3; ctx.strokeStyle = '#FFB800'; ctx.stroke(); }
      else { ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke(); }

      ctx.font = `600 ${Math.max(12, r * 1.3)}px Inter, sans-serif`;
      ctx.fillStyle = '#0E1420';
      ctx.textAlign = 'center';
      ctx.fillText(n.label, n.x, n.y - r - 6);
    });

    els.nodeCount.textContent = nodes.length + ' nodes';
    els.edgeCount.textContent = edges.length + ' edges';
  }

  // ==================== COORDINATE MAPPING ====================
  function canvasPointFromEvent(evt) {
    const rect = els.canvas.getBoundingClientRect();
    const clientX = evt.touches ? evt.touches[0].clientX : evt.clientX;
    const clientY = evt.touches ? evt.touches[0].clientY : evt.clientY;
    const scaleX = els.canvas.width / rect.width;
    const scaleY = els.canvas.height / rect.height;
    return { x: (clientX - rect.left) * scaleX, y: (clientY - rect.top) * scaleY, clientX, clientY, rect };
  }
  function findNodeNear(pt) {
    const hitR = Math.max(14, els.canvas.width * 0.016);
    let best = null, bestD = hitR;
    nodes.forEach(n => {
      const d = Math.hypot(n.x - pt.x, n.y - pt.y);
      if (d < bestD) { bestD = d; best = n; }
    });
    return best;
  }

  // ==================== MODE TOOLBAR ====================
  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      mode = btn.dataset.mode;
      edgeFirstNode = null;
      document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('is-active', b === btn));
      render();
    });
  });

  // ==================== NODE POPOVER ====================
  function openPopover(node, screenX, screenY) {
    closePopover();
    const wrapRect = els.canvasWrap.getBoundingClientRect();
    const pop = document.createElement('div');
    pop.id = 'nodePopover';
    pop.style.cssText = `position:absolute; left:${screenX - wrapRect.left + 12}px; top:${screenY - wrapRect.top}px;
      background:#fff; border:1px solid var(--mist); border-radius:10px; padding:12px; width:220px;
      box-shadow:0 12px 30px rgba(14,20,32,.18); z-index:10;`;
    pop.innerHTML = `
      <label style="margin-top:0;">Label</label>
      <input type="text" id="popLabel" value="${node.label ? node.label.replace(/"/g, '"') : ''}" placeholder="e.g. Room 204">
      <label>Type</label>
      <select id="popType">
        ${['room', 'junction', 'entrance', 'stairs', 'lift'].map(t => `<option value="${t}" ${node.type === t ? 'selected' : ''}>${t}</option>`).join('')}
      </select>
      <div style="display:flex; gap:8px; margin-top:12px;">
        <button class="btn btn-primary btn-sm" id="popSave" style="flex:1;">Save</button>
        ${node.id ? '<button class="btn btn-danger btn-sm" id="popDelete">Delete</button>' : ''}
      </div>
      <button class="btn btn-ghost btn-sm" id="popCancel" style="width:100%; margin-top:8px;">Cancel</button>
    `;
    els.canvasWrap.appendChild(pop);

    document.getElementById('popSave').addEventListener('click', async () => {
      const label = document.getElementById('popLabel').value.trim() || 'Untitled';
      const type = document.getElementById('popType').value;
      if (node.id) {
        node.label = label; node.type = type;
        await WPDB.Nodes.update(node);
      } else {
        const created = await WPDB.Nodes.create({ floorId: currentFloor.id, x: node.x, y: node.y, label, type });
        nodes.push(created);
      }
      closePopover(); render();
    });
    const del = document.getElementById('popDelete');
    if (del) del.addEventListener('click', async () => {
      await WPDB.Nodes.remove(node.id);
      nodes = nodes.filter(n => n.id !== node.id);
      edges = edges.filter(e => e.aId !== node.id && e.bId !== node.id);
      closePopover(); render();
    });
    document.getElementById('popCancel').addEventListener('click', () => { closePopover(); render(); });
  }
  function closePopover() { const p = document.getElementById('nodePopover'); if (p) p.remove(); }

  // ==================== CANVAS INTERACTION ====================
  els.canvas.addEventListener('mousedown', (e) => {
    const pt = canvasPointFromEvent(e);
    if (calibPicking) {
      calibPoints.push(pt);
      if (calibPoints.length > 2) calibPoints = [pt];
      render();
      return;
    }
    if (mode === 'select') {
      const hit = findNodeNear(pt);
      if (hit) { dragNode = hit; dragMoved = false; }
      return;
    }
  });

  els.canvas.addEventListener('mousemove', (e) => {
    if (!dragNode) return;
    const pt = canvasPointFromEvent(e);
    dragNode.x = pt.x; dragNode.y = pt.y; dragMoved = true;
    render();
  });

  window.addEventListener('mouseup', async () => {
    if (dragNode) {
      if (dragMoved) {
        await WPDB.Nodes.update(dragNode);
        await recomputeEdgesForNode(dragNode.id);
      }
      dragNode = null;
    }
  });

  els.canvas.addEventListener('click', async (e) => {
    if (calibPicking || (dragNode !== null)) return;
    const pt = canvasPointFromEvent(e);

    if (mode === 'node') {
      const hit = findNodeNear(pt);
      if (hit) { openPopover(hit, e.clientX, e.clientY); return; }
      openPopover({ x: pt.x, y: pt.y, label: '', type: 'room' }, e.clientX, e.clientY);
      return;
    }

    if (mode === 'edge') {
      const hit = findNodeNear(pt);
      if (!hit) return;
      if (!edgeFirstNode) { edgeFirstNode = hit.id; render(); return; }
      if (edgeFirstNode === hit.id) { edgeFirstNode = null; render(); return; }
      const a = nodes.find(n => n.id === edgeFirstNode);
      const dist = WPPath.pixelDistance(a, hit) / (currentFloor.pxPerMeter || 1);
      const edge = await WPDB.Edges.create({ floorId: currentFloor.id, aId: edgeFirstNode, bId: hit.id, distanceM: dist });
      edges.push(edge);
      edgeFirstNode = null;
      render();
      return;
    }

    if (mode === 'select') {
      if (dragMoved) { dragMoved = false; return; }
      const hit = findNodeNear(pt);
      if (hit) openPopover(hit, e.clientX, e.clientY);
    }
  });

  async function recomputeEdgesForNode(nodeId) {
    const touched = edges.filter(e => e.aId === nodeId || e.bId === nodeId);
    for (const e of touched) {
      const a = nodes.find(n => n.id === e.aId), b = nodes.find(n => n.id === e.bId);
      if (!a || !b) continue;
      e.distanceM = WPPath.pixelDistance(a, b) / (currentFloor.pxPerMeter || 1);
      await WPDB.Edges.create(e);
    }
  }

  // ==================== CALIBRATION: SCALE ====================
  els.btnCalibScale.addEventListener('click', () => {
    calibPicking = true; calibPoints = [];
    els.btnCalibScale.textContent = 'Click two points on the map…';
  });
  els.btnSaveScale.addEventListener('click', async () => {
    const meters = parseFloat(els.calibMeters.value);
    if (calibPoints.length < 2 || !meters || meters <= 0) {
      alert('Pick two points on the map and enter the real distance between them in metres.');
      return;
    }
    const pxDist = WPPath.pixelDistance(calibPoints[0], calibPoints[1]);
    currentFloor.pxPerMeter = pxDist / meters;
    await WPDB.Floors.update(currentFloor);
    els.scaleReadout.textContent = `Scale set: ${currentFloor.pxPerMeter.toFixed(1)} px = 1 metre`;
    calibPicking = false; calibPoints = [];
    els.btnCalibScale.textContent = 'Pick 2 points';
    edges = await WPDB.Edges.byFloor(currentFloor.id);
    for (const e of edges) {
      const a = nodes.find(n => n.id === e.aId), b = nodes.find(n => n.id === e.bId);
      if (!a || !b) continue;
      e.distanceM = WPPath.pixelDistance(a, b) / currentFloor.pxPerMeter;
      await WPDB.Edges.create(e);
    }
    render();
  });

  // ==================== CALIBRATION: NORTH ====================
  els.northManual.addEventListener('change', async () => {
    if (!currentFloor) return;
    currentFloor.northOffsetDeg = ((parseFloat(els.northManual.value) || 0) % 360 + 360) % 360;
    await WPDB.Floors.update(currentFloor);
    els.northReadout.textContent = `North offset: ${Math.round(currentFloor.northOffsetDeg)}° (image-up + offset = compass North)`;
  });

  els.btnCaptureNorth.addEventListener('click', async () => {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      try { const res = await DeviceOrientationEvent.requestPermission(); if (res !== 'granted') { alert('Compass permission denied.'); return; } }
      catch (e) { alert('Could not request compass permission: ' + e.message); return; }
    }
    els.btnCaptureNorth.textContent = 'Hold phone flat, facing map-up…';
    const handler = async (evt) => {
      let heading = null;
      if (typeof evt.webkitCompassHeading === 'number') heading = evt.webkitCompassHeading;
      else if (evt.absolute && evt.alpha != null) heading = (360 - evt.alpha) % 360;
      if (heading == null) return;
      window.removeEventListener('deviceorientation', handler);
      window.removeEventListener('deviceorientationabsolute', handler);
      currentFloor.northOffsetDeg = heading;
      await WPDB.Floors.update(currentFloor);
      els.northManual.value = Math.round(heading);
      els.northReadout.textContent = `North offset: ${Math.round(heading)}° (captured from device compass)`;
      els.btnCaptureNorth.textContent = 'Capture from phone compass';
    };
    window.addEventListener('deviceorientationabsolute', handler);
    window.addEventListener('deviceorientation', handler);
  });

  // ==================== QR SHEET ====================
  async function renderQrSheet() {
    els.qrSheet.innerHTML = '';
    for (const n of nodes) {
      const payload = JSON.stringify({ v: 1, floorId: n.floorId, nodeId: n.id });
      els.qrTemp.innerHTML = '';
      new QRCode(els.qrTemp, { text: payload, width: 128, height: 128, correctLevel: QRCode.CorrectLevel.M });
      await new Promise(r => setTimeout(r, 30));
      const src = els.qrTemp.querySelector('canvas')?.toDataURL() || els.qrTemp.querySelector('img')?.src;
      const tile = document.createElement('div');
      tile.className = 'qr-tile';
      tile.innerHTML = `<img src="${src}" width="110" height="110" alt="QR for ${n.label}">
        <div class="label">${n.label}</div>`;
      els.qrSheet.appendChild(tile);
    }
  }
  els.btnPrintQR.addEventListener('click', () => window.print());

  // ==================== EXPORT / IMPORT ====================
  els.btnExport.addEventListener('click', async () => {
    const data = await WPDB.exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'waypoint-dataset.json';
    a.click();
  });
  els.importFile.addEventListener('change', async () => {
    const file = els.importFile.files[0];
    if (!file) return;
    const text = await file.text();
    try {
      const json = JSON.parse(text);
      await WPDB.importAll(json, { replace: false });
      alert('Dataset imported.');
      await refreshFloorList();
    } catch (e) {
      alert('Could not import that file: ' + e.message);
    }
    els.importFile.value = '';
  });

  // ==================== FLOOR MANAGEMENT ====================
  els.btnAddFloor.addEventListener('click', async () => {
    const name = els.newFloorName.value.trim();
    const file = els.newFloorImage.files[0];
    if (!name || !file) { alert('Give the floor a name and pick an image.'); return; }
    const dataUrl = await fileToDataUrl(file);
    const dims = await imageDims(dataUrl);
    const floor = await WPDB.Floors.create({ name, imageData: dataUrl, widthPx: dims.w, heightPx: dims.h });
    els.newFloorName.value = ''; els.newFloorImage.value = '';
    await refreshFloorList(floor.id);
  });

  els.btnDeleteFloor.addEventListener('click', async () => {
    if (!currentFloor) return;
    if (!confirm(`Delete "${currentFloor.name}" and every pin on it? This can't be undone.`)) return;
    await WPDB.Floors.remove(currentFloor.id);
    await refreshFloorList();
  });

  els.btnLoadSample.addEventListener('click', async () => {
    await WPDB.loadSample();
    await refreshFloorList('floor_sample');
  });

  els.updateFloorImage.addEventListener('change', async () => {
    const file = els.updateFloorImage.files[0];
    if (!file) return;
    // if no floor selected yet, just pick the first one
    if (!currentFloor) {
      const all = await WPDB.Floors.all();
      if (!all.length) { alert('Import your dataset JSON first, then update the image.'); return; }
      currentFloor = all[0];
    }
    const dataUrl = await fileToDataUrl(file);
    const dims = await imageDims(dataUrl);
    currentFloor.imageData = dataUrl;
    currentFloor.widthPx = dims.w;
    currentFloor.heightPx = dims.h;
    await WPDB.Floors.update(currentFloor);
    els.updateFloorImage.value = '';
    await loadFloor(currentFloor.id);
    alert('✓ Image updated!');
  });

  els.floorJsonImport.addEventListener('change', async () => {
    const file = els.floorJsonImport.files[0];
    if (!file) return;
    els.floorJsonStatus.textContent = 'Reading…';
    try {
      const json = JSON.parse(await file.text());
      await WPDB.importAll(json, { replace: false });
      els.floorJsonStatus.textContent = `✓ Imported "${file.name}" — ${json.floors?.length || 0} floor(s) loaded.`;
      await refreshFloorList();
    } catch (e) {
      els.floorJsonStatus.textContent = 'Error: ' + e.message;
    }
    els.floorJsonImport.value = '';
  });

  // ==================== EXPORT / IMPORT (Cloud) ====================
  els.btnCloudSave.addEventListener('click', async () => {
    if (!currentFloor) return;
    if (!WPCloud || !WPCloud.push) { alert('Cloud sync not configured — see SETUP.md'); return; }
    els.cloudStatus.textContent = 'Saving…';
    try {
      const data = await WPDB.exportAll();
      const code = await WPCloud.push(data, els.cloudCode.value.trim());
      els.cloudCode.value = code;
      localStorage.setItem('wp_building_code', code);
      els.cloudStatus.textContent = `Saved. Building Code: ${code} — enter this in Navigate on any other device.`;
    } catch (e) {
      els.cloudStatus.textContent = 'Error: ' + e.message;
    }
  });

  els.btnCloudLoad.addEventListener('click', async () => {
    const code = els.cloudCode.value.trim();
    if (!code) { alert('Enter a building code first.'); return; }
    if (!WPCloud || !WPCloud.pull) { alert('Cloud sync not configured — see SETUP.md'); return; }
    els.cloudStatus.textContent = 'Loading…';
    try {
      const data = await WPCloud.pull(code);
      if (!data) { els.cloudStatus.textContent = 'No building found with that code.'; return; }
      await WPDB.importAll(data, { replace: false });
      localStorage.setItem('wp_building_code', code.toUpperCase());
      els.cloudStatus.textContent = `Loaded building ${code.toUpperCase()}.`;
      await refreshFloorList();
    } catch (e) {
      els.cloudStatus.textContent = 'Error: ' + e.message;
    }
  });

  // ==================== HELPER FUNCTIONS ====================
  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }
  function imageDims(src) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.src = src;
    });
  }

  // ==================== CLOUD BUILDING PICKER ====================
  async function loadCloudBuildingPicker() {
    const c = window.WPCloud;
    if (!c || !c.configured()) {
      els.cloudBuildingPicker.innerHTML = '<option value="">— Firebase not configured —</option>';
      return;
    }
    els.cloudBuildingPicker.innerHTML = '<option value="">— Loading… —</option>';
    try {
      const buildings = await c.listBuildings();
      if (!buildings.length) {
        els.cloudBuildingPicker.innerHTML = '<option value="">— No cloud buildings yet —</option>';
        return;
      }
      els.cloudBuildingPicker.innerHTML =
        '<option value="">— Select a cloud building —</option>' +
        buildings.map(b => `<option value="${b.code}">${b.name} (${b.code})</option>`).join('');
    } catch (e) {
      console.error('loadCloudBuildingPicker failed:', e);
      els.cloudBuildingPicker.innerHTML = '<option value="">— Failed: ' + e.message + ' —</option>';
    }
  }

  els.btnCloudPickerLoad.addEventListener('click', async () => {
    const code = els.cloudBuildingPicker.value;
    if (!code) { els.cloudPickerStatus.textContent = 'Select a building first.'; return; }
    els.cloudPickerStatus.textContent = 'Loading…';
    try {
      const data = await window.WPCloud.pull(code);
      if (!data) { els.cloudPickerStatus.textContent = 'Not found.'; return; }
      await WPDB.importAll(data, { replace: true });
      els.cloudPickerStatus.textContent = `✓ Loaded ${code}`;
      await refreshFloorList();
    } catch (e) {
      els.cloudPickerStatus.textContent = 'Error: ' + e.message;
    }
  });

  // ==================== INIT ====================
  refreshFloorList();
  // defer cloud picker until Firebase SDK is ready
  window.addEventListener('load', loadCloudBuildingPicker);
})();