// admin-new.js - Admin panel with authentication gate

(() => {
  const els = {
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
    // Auth elements
    authGate: document.getElementById('authGate'),
    adminEmail: document.getElementById('adminEmail'),
    adminPass: document.getElementById('adminPass'),
    adminLoginBtn: document.getElementById('adminLoginBtn'),
    loginError: document.getElementById('loginError')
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

  // ==================== AUTH ====================
  async function showAuthGate() {
    els.authGate.style.display = 'flex';
    els.loginError.style.display = 'none';
    els.adminEmail.value = '';
    els.adminPass.value = '';
  }

  async function hideAuthGate() {
    els.authGate.style.display = 'none';
  }

  els.adminLoginBtn.addEventListener('click', async () => {
    const email = els.adminEmail.value.trim();
    const pass = els.adminPass.value;
    els.adminLoginBtn.textContent = 'Logging in...';
    els.adminLoginBtn.disabled = true;

    try {
      if (!WPCloud || !WPCloud.getAuth) {
        alert('Firebase auth not configured. Check your FIREBASE_CONFIG.');
        return;
      }
      const auth = await WPCloud.getAuth();
      await auth.signInWithEmailAndPassword(email, pass);
      hideAuthGate();
    } catch (e) {
      els.loginError.textContent = e.message || 'Login failed';
      els.loginError.style.display = 'block';
      els.adminLoginBtn.textContent = 'Login';
      els.adminLoginBtn.disabled = false;
    }
  });

  // ==================== REST OF ADMIN ====================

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

    // Load floor image
    floorImage = new Image();
    floorImage.onload = () => {
      ctx.clearRect(0, 0, els.canvas.width, els.canvas.height);
      ctx.drawImage(floorImage, 0, 0, els.canvas.width, els.canvas.height);
      render();
    };
    floorImage.onerror = () => {
      console.warn('Failed to load floor image:', currentFloor.imageData);
    };

    if (currentFloor.imageData.startsWith('http') || currentFloor.imageData.startsWith('data:')) {
      floorImage.src = currentFloor.imageData;
    } else {
      floorImage.src = './' + currentFloor.imageData;
    }

    nodes = await WPDB.Nodes.byFloor(currentFloor.id);
    edges = await WPDB.Edges.byFloor(currentFloor.id);
    render();
  }

  els.floorSelect.addEventListener('change', () => refreshFloorList(els.floorSelect.value));

  // ... rest of admin functions (add floor, delete, calibrate, etc.)
  // See full admin.js for complete implementation

  // ==================== START ====================
  // Check auth on load
  if (WPCloud && WPCloud.isAuthenticated) {
    WPCloud.isAuthenticated().then(isAuth => {
      if (!isAuth) {
        showAuthGate();
      } else {
        hideAuthGate();
        refreshFloorList();
      }
    }).catch(() => showAuthGate());
  } else {
    // If auth not available, proceed anyway (for testing)
    refreshFloorList();
  }

  // Logout handler
  window.addEventListener('logout', async () => {
    if (WPCloud && WPCloud.signOut) {
      await WPCloud.signOut();
    }
    showAuthGate();
  });
})();