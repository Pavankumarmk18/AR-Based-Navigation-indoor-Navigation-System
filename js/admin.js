// ==================== DOM ELEMENTS ====================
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
    importFile: document.getElementById('importFile')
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

  // ==================== FLOOR FUNCTIONS ====================
  async function refreshFloorList(selectId) {
    const floors = await WPDB.Floors.all();
    els.floorSelect.innerHTML = floors.length
      ? floors.map(f => `<option value="${f.id}">${f.name}</option>`).join('')
      : '<option value="">— none yet —</option>';
    if (selectId) els.floorSelect.value = selectId;
    if (els.floorSelect.value) await loadFloor(els.floorSelect.value);
  }

  async function loadFloor(id) {
    currentFloor = await WPDB.Floors.get(id);
    if (!currentFloor) return;

    els.calibCard.style.display = 'block';
    els.editorArea.style.display = 'block';
    els.northManual.value = currentFloor.northOffsetDeg || 0;
    els.scaleReadout.textContent = currentFloor.pxPerMeter
      ? `Scale set: ${currentFloor.pxPerMeter.toFixed(1)} px = 1 metre`
      : 'No scale set';

    floorImage = new Image();
    floorImage.onload = () => {
      ctx.clearRect(0, 0, els.canvas.width, els.canvas.height);
      ctx.drawImage(floorImage, 0, 0, els.canvas.width, els.canvas.height);
      render();
    };
    if (currentFloor.imageData.startsWith('http') || currentFloor.imageData.startsWith('data:')) {
      floorImage.src = currentFloor.imageData;
    } else {
      floorImage.src = './' + currentFloor.imageData;
    }

    nodes = await WPDB.Nodes.byFloor(currentFloor.id);
    edges = await WPDB.Edges.byFloor(currentFloor.id);
    els.nodeCount.textContent = nodes.length + ' nodes';
    els.edgeCount.textContent = edges.length + ' edges';
  }

  els.floorSelect.addEventListener('change', () => refreshFloorList(els.floorSelect.value));

  // ==================== CANVAS RENDERING ====================
  function render() {
    ctx.clearRect(0, 0, els.canvas.width, els.canvas.height);
    if (floorImage) ctx.drawImage(floorImage, 0, 0, els.canvas.width, els.canvas.height);

    ctx.strokeStyle = TYPE_COLOR.room;
    ctx.lineWidth = 2;
    edges.forEach(e => {
      const a = nodes.find(n => n.id === e.aId), b = nodes.find(n => n.id === e.bId);
      if (!a || !b) return;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    });

    nodes.forEach(n => {
      ctx.beginPath();
      ctx.arc(n.x, n.y, 8, 0, Math.PI * 2);
      ctx.fillStyle = TYPE_COLOR[n.type] || '#4A5163';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    });

    els.nodeCount.textContent = nodes.length + ' nodes';
    els.edgeCount.textContent = edges.length + ' edges';
  }

  // ==================== LOADING SAMPLE ====================
  els.btnLoadSample.addEventListener('click', async () => {
    try {
      await WPDB.loadSample();
      await refreshFloorList();
      alert('Sample dataset loaded!');
    } catch (e) {
      alert('Failed to load sample: ' + e.message);
    }
  });

  // ==================== INIT ====================
  refreshFloorList();
})();