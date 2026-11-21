// login-ui.js - Simple authentication gate for Admin panel

import { getAuth, signInWithEmailAndPassword, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const ADMIN_EMAIL = 'admin@yourdomain.com';  // CHANGE THIS
const ADMIN_PASSWORD = 'your-secure-password'; // CHANGE THIS

function showLoginGate() {
  const existing = document.getElementById('adminLoginGate');
  if (existing) existing.remove();

  const gate = document.createElement('div');
  gate.id = 'adminLoginGate';
  gate.innerHTML = `
    <div style="position:fixed; inset:0; background:rgba(0,0,0,0.7); display:flex; align-items:center; justify-content:center; z-index:1000;">
      <div style="background:#fff; padding:24px; border-radius:8px; max-width:320px; text-align:center;">
        <h2>Admin Login Required</h2>
        <p>Firebase Auth detected. Enter credentials to access admin tools.</p>
        <input type="email" id="adminEmail" placeholder="Email" style="width:100%; margin:8px 0; padding:8px; border:1px solid #ccc; border-radius:4px;">
        <input type="password" id="adminPass" placeholder="Password" style="width:100%; margin:8px 0; padding:8px; border:1px solid #ccc; border-radius:4px;">
        <button id="adminLoginBtn" class="btn btn-primary" style="width:100%;">Login</button>
        <p id="loginError" style="color:#e74c3c; margin-top:8px; display:none;"></p>
      </div>
    </div>
  `;
  document.body.appendChild(gate);

  document.getElementById('adminLoginBtn').addEventListener('click', async () => {
    const email = document.getElementById('adminEmail').value;
    const pass = document.getElementById('adminPass').value;
    const btn = document.getElementById('adminLoginBtn');
    const err = document.getElementById('loginError');

    btn.textContent = 'Logging in...';
    btn.disabled = true;

    try {
      await signInWithEmailAndPassword(getAuth(), email, pass);
      gate.style.display = 'none';
    } catch (e) {
      err.textContent = e.message;
      err.style.display = 'block';
      btn.textContent = 'Login';
      btn.disabled = false;
    }
  });
}

// Check auth on load
onAuthStateChanged(getAuth(), (user) => {
  if (!user) {
    showLoginGate();
  }
});