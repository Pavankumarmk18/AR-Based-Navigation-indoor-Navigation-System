/* auth.js — simple role-based auth using sessionStorage */

const AUTH = (() => {
  const USERS = {
    admin: { password: 'admin123', role: 'admin' },
    user:  { password: 'user123',  role: 'user'  }
  };

  // Pages accessible by role
  const ACCESS = {
    admin: ['index.html', 'admin.html', 'navigate.html', 'ar.html', 'login.html', ''],
    user:  ['navigate.html', 'ar.html', 'login.html']
  };

  function login(username, password) {
    const u = USERS[username.toLowerCase()];
    if (!u || u.password !== password) return false;
    sessionStorage.setItem('auth_user', username.toLowerCase());
    sessionStorage.setItem('auth_role', u.role);
    return u.role;
  }

  function logout() {
    sessionStorage.removeItem('auth_user');
    sessionStorage.removeItem('auth_role');
    window.location.href = 'login.html';
  }

  function getRole() {
    return sessionStorage.getItem('auth_role');
  }

  function getUser() {
    return sessionStorage.getItem('auth_user');
  }

  function guard() {
    const role = getRole();
    if (!role) { window.location.href = 'login.html'; return; }

    const page = window.location.pathname.split('/').pop() || 'index.html';
    const allowed = ACCESS[role] || [];
    if (!allowed.includes(page)) {
      // Redirect user to their allowed page
      window.location.href = role === 'user' ? 'navigate.html' : 'login.html';
    }
  }

  return { login, logout, getRole, getUser, guard };
})();
