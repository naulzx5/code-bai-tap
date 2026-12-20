import {
  apiRequest,
  clearToken,
  getToken,
  openModal,
  closeModal,
  getOpenModalId,
  showToast,
} from './api.js';
import { hasPermission, applyPermissionVisibility } from './permissions.js';
import { createStudentsController } from './students.js';
import { createUsersController } from './users.js';
import { createRolesController } from './roles.js';

const currentUserNameEl = document.getElementById('current-user-name');
const currentUserRoleEl = document.getElementById('current-user-role');
const logoutBtn = document.getElementById('btn-logout');
const shortcutsBtn = document.getElementById('btn-shortcuts');
const noAccessBanner = document.getElementById('no-access-banner');

const confirmTitleEl = document.getElementById('confirm-title');
const confirmMessageEl = document.getElementById('confirm-message');
const confirmOkBtn = document.getElementById('confirm-ok-btn');

let currentUser = null;
let activeTab = 'students';
let confirmCallback = null;

function getContext() {
  return {
    currentUser,
    refreshMe,
    openConfirm,
  };
}

const studentsCtrl = createStudentsController(getContext);
const usersCtrl = createUsersController(getContext);
const rolesCtrl = createRolesController(getContext);

function openConfirm({ title, message, onConfirm }) {
  confirmTitleEl.textContent = title || 'Xác nhận';
  confirmMessageEl.textContent = message || 'Bạn có chắc muốn thực hiện thao tác này?';
  confirmCallback = onConfirm;
  openModal('confirm-modal');
}

confirmOkBtn.addEventListener('click', async () => {
  if (typeof confirmCallback !== 'function') return;
  const cb = confirmCallback;
  confirmOkBtn.disabled = true;
  try {
    await cb();
    closeModal('confirm-modal');
    confirmCallback = null;
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    confirmOkBtn.disabled = false;
  }
});

function switchTab(tabName) {
  const tabMap = {
    students: { panelId: 'tab-students', perm: 'student.read', loader: () => studentsCtrl.load() },
    users: { panelId: 'tab-users', perm: 'user.read', loader: () => usersCtrl.load() },
    roles: { panelId: 'tab-roles', perm: 'role.read', loader: () => rolesCtrl.load() },
  };

  const allowedTabs = Object.keys(tabMap).filter((k) =>
    hasPermission(currentUser, tabMap[k].perm)
  );

  if (allowedTabs.length === 0) {
    Object.values(tabMap).forEach((cfg) =>
      document.getElementById(cfg.panelId).classList.add('hidden')
    );
    noAccessBanner.classList.remove('hidden');
    return;
  }

  noAccessBanner.classList.add('hidden');
  activeTab = allowedTabs.includes(tabName) ? tabName : allowedTabs[0];

  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-tab') === activeTab);
  });

  Object.entries(tabMap).forEach(([key, cfg]) => {
    document.getElementById(cfg.panelId).classList.toggle('hidden', key !== activeTab);
  });

  tabMap[activeTab].loader();
}

async function refreshMe() {
  const res = await apiRequest('/api/auth/me');
  currentUser = res.data;
  currentUserNameEl.textContent = currentUser.full_name;
  currentUserRoleEl.textContent = currentUser.role_name;
  applyPermissionVisibility(currentUser);
  return currentUser;
}

document.querySelectorAll('.nav-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    switchTab(btn.getAttribute('data-tab'));
  });
});

document.querySelectorAll('[data-close-modal]').forEach((btn) => {
  btn.addEventListener('click', () => {
    closeModal(btn.getAttribute('data-close-modal'));
  });
});

document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      closeModal(backdrop.id);
    }
  });
});

shortcutsBtn.addEventListener('click', () => openModal('shortcuts-modal'));

logoutBtn.addEventListener('click', () => {
  clearToken();
  window.location.href = '/login.html';
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const openId = getOpenModalId();
    if (openId) {
      e.preventDefault();
      closeModal(openId);
    }
    return;
  }

  if (!e.altKey || e.ctrlKey || e.metaKey) return;

  const code = e.code || `Key${String(e.key || '').toUpperCase()}`;

  if (code === 'KeyH') {
    e.preventDefault();
    openModal('shortcuts-modal');
    return;
  }

  if (code === 'KeyS') {
    const openId = getOpenModalId();
    if (openId) {
      const form = document.querySelector(`#${openId} form`);
      if (form) {
        e.preventDefault();
        form.requestSubmit();
      }
    }
    return;
  }

  if (getOpenModalId()) return;

  if (activeTab === 'students') {
    const handled = studentsCtrl.triggerShortcut(code);
    if (handled) e.preventDefault();
  }
});

async function bootstrap() {
  if (!getToken()) {
    window.location.href = '/login.html';
    return;
  }

  try {
    await refreshMe();
    switchTab('students');
  } catch {
    clearToken();
    window.location.href = '/login.html';
  }
}

bootstrap();
