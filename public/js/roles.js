import { apiRequest, escapeHtml, openModal, closeModal, showToast } from './api.js';
import { hasPermission } from './permissions.js';

export function createRolesController(getContext) {
  const rolesListEl = document.getElementById('roles-list');
  const detailTitle = document.getElementById('role-detail-title');
  const detailSubtitle = document.getElementById('role-detail-subtitle');
  const lockedAlert = document.getElementById('role-locked-alert');
  const roleNameInput = document.getElementById('role-name-input');
  const roleDescInput = document.getElementById('role-desc-input');
  const matrixHead = document.getElementById('role-matrix-head');
  const matrixBody = document.getElementById('role-matrix-body');
  const saveRoleBtn = document.getElementById('btn-save-role');
  const deleteRoleBtn = document.getElementById('btn-delete-role');
  const addRoleBtn = document.getElementById('btn-add-role');

  const roleForm = document.getElementById('role-form');
  const roleFormError = document.getElementById('role-form-error');
  const rCodeInput = document.getElementById('r-code');
  const rNameInput = document.getElementById('r-name');
  const rDescInput = document.getElementById('r-description');

  let roles = [];
  let permCatalog = { modules: [], actions: [], permissions: [] };
  let selectedRoleId = null;

  function renderRolesList() {
    if (roles.length === 0) {
      rolesListEl.innerHTML = '<div style="padding:12px;color:var(--text-muted);">Chưa có vai trò</div>';
      return;
    }

    rolesListEl.innerHTML = roles
      .map((role) => {
        const isActive = role.id === selectedRoleId;
        const lockBadge = role.is_system
          ? '<span class="badge badge-warning">Hệ thống</span>'
          : `<span class="badge badge-muted">${role.user_count || 0} user</span>`;

        return `
          <button type="button" class="role-item ${isActive ? 'active' : ''}" data-role-id="${role.id}">
            <div class="role-item-top">
              <strong>${escapeHtml(role.name)}</strong>
              ${lockBadge}
            </div>
            <small style="color:var(--text-muted);">${escapeHtml(role.code)} · ${role.permissions.length} quyền</small>
          </button>
        `;
      })
      .join('');
  }

  function renderMatrix() {
    const { currentUser } = getContext();
    const role = roles.find((r) => r.id === selectedRoleId);
    const canUpdate = hasPermission(currentUser, 'role.update');
    const canDelete = hasPermission(currentUser, 'role.delete');

    if (!role) {
      detailTitle.textContent = 'Chọn vai trò';
      detailSubtitle.textContent = '';
      lockedAlert.classList.add('hidden');
      matrixHead.innerHTML = '';
      matrixBody.innerHTML = '';
      saveRoleBtn.disabled = true;
      deleteRoleBtn.disabled = true;
      return;
    }

    const isLocked = Boolean(role.is_system);
    const editable = canUpdate && !isLocked;

    detailTitle.textContent = role.name;
    detailSubtitle.textContent = `Mã vai trò: ${role.code}`;
    lockedAlert.classList.toggle('hidden', !isLocked);

    roleNameInput.value = role.name;
    roleDescInput.value = role.description || '';
    roleNameInput.disabled = !editable;
    roleDescInput.disabled = !editable;

    saveRoleBtn.disabled = !editable;
    deleteRoleBtn.disabled = !canDelete || isLocked;

    const actions = permCatalog.actions || [];
    const modules = permCatalog.modules || [];
    const perms = permCatalog.permissions || [];
    const permByKey = new Map(perms.map((p) => [`${p.module}.${p.action}`, p]));
    const assigned = new Set(role.permissions || []);

    matrixHead.innerHTML = `
      <tr>
        <th>Chức năng / Module</th>
        ${actions.map((a) => `<th>${escapeHtml(a.label)}</th>`).join('')}
      </tr>
    `;

    matrixBody.innerHTML = modules
      .map((mod) => {
        const cells = actions
          .map((act) => {
            const code = `${mod.key}.${act.key}`;
            const perm = permByKey.get(code);
            if (!perm) {
              return '<td style="color:var(--text-muted);">—</td>';
            }
            const checked = assigned.has(code) ? 'checked' : '';
            const disabled = editable ? '' : 'disabled';
            return `
              <td>
                <input
                  type="checkbox"
                  class="perm-checkbox"
                  data-perm-code="${escapeHtml(code)}"
                  aria-label="${escapeHtml(perm.name)}"
                  ${checked}
                  ${disabled}
                />
              </td>
            `;
          })
          .join('');

        return `
          <tr>
            <td><strong>${escapeHtml(mod.label)}</strong></td>
            ${cells}
          </tr>
        `;
      })
      .join('');
  }

  async function load() {
    const { currentUser } = getContext();
    if (!hasPermission(currentUser, 'role.read')) return;

    try {
      const [rolesRes, permRes] = await Promise.all([
        apiRequest('/api/roles'),
        apiRequest('/api/permissions'),
      ]);
      roles = rolesRes.data || [];
      permCatalog = permRes.data || { modules: [], actions: [], permissions: [] };

      if (!roles.some((r) => r.id === selectedRoleId)) {
        selectedRoleId = roles[0]?.id || null;
      }
      renderRolesList();
      renderMatrix();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  rolesListEl.addEventListener('click', (e) => {
    const item = e.target.closest('[data-role-id]');
    if (!item) return;
    selectedRoleId = Number(item.getAttribute('data-role-id'));
    renderRolesList();
    renderMatrix();
  });

  saveRoleBtn.addEventListener('click', async () => {
    const role = roles.find((r) => r.id === selectedRoleId);
    if (!role || role.is_system) return;

    const checkedCodes = [...matrixBody.querySelectorAll('.perm-checkbox:checked')].map((cb) =>
      cb.getAttribute('data-perm-code')
    );

    saveRoleBtn.disabled = true;
    try {
      await apiRequest(`/api/roles/${role.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: roleNameInput.value.trim(),
          description: roleDescInput.value.trim(),
          permissions: checkedCodes,
        }),
      });
      showToast(`Đã lưu phân quyền cho vai trò "${roleNameInput.value.trim()}"`);
      await load();
      await getContext().refreshMe();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      renderMatrix();
    }
  });

  deleteRoleBtn.addEventListener('click', () => {
    const role = roles.find((r) => r.id === selectedRoleId);
    if (!role || role.is_system) return;

    getContext().openConfirm({
      title: 'Xóa vai trò',
      message: `Bạn có chắc muốn xóa vai trò "${role.name}" (${role.code})?`,
      onConfirm: async () => {
        await apiRequest(`/api/roles/${role.id}`, { method: 'DELETE' });
        showToast(`Đã xóa vai trò "${role.name}"`);
        selectedRoleId = null;
        await load();
      },
    });
  });

  addRoleBtn.addEventListener('click', () => {
    roleFormError.classList.add('hidden');
    rCodeInput.value = '';
    rNameInput.value = '';
    rDescInput.value = '';
    openModal('role-modal');
    rCodeInput.focus();
  });

  roleForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    roleFormError.classList.add('hidden');
    try {
      const res = await apiRequest('/api/roles', {
        method: 'POST',
        body: JSON.stringify({
          code: rCodeInput.value.trim().toLowerCase(),
          name: rNameInput.value.trim(),
          description: rDescInput.value.trim(),
          permissions: ['student.read'],
        }),
      });
      closeModal('role-modal');
      selectedRoleId = res.data.id;
      showToast(`Đã tạo vai trò "${res.data.name}"`);
      await load();
    } catch (err) {
      roleFormError.textContent = err.errors?.[0]?.message || err.message;
      roleFormError.classList.remove('hidden');
    }
  });

  return { load };
}
