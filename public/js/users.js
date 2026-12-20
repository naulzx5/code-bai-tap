import { apiRequest, escapeHtml, openModal, closeModal, showToast } from './api.js';
import { hasPermission } from './permissions.js';

export function createUsersController(getContext) {
  const tbody = document.getElementById('users-tbody');
  const addBtn = document.getElementById('btn-add-user');

  const userForm = document.getElementById('user-form');
  const userModalTitle = document.getElementById('user-modal-title');
  const userFormError = document.getElementById('user-form-error');
  const uUsername = document.getElementById('u-username');
  const uPasswordGroup = document.getElementById('u-password-group');
  const uPassword = document.getElementById('u-password');
  const uFullName = document.getElementById('u-full_name');
  const uEmail = document.getElementById('u-email');
  const uRoleId = document.getElementById('u-role_id');

  const passwordForm = document.getElementById('password-form');
  const pwUserLabel = document.getElementById('pw-user-label');
  const pwFormError = document.getElementById('pw-form-error');
  const pwNewInput = document.getElementById('pw-new-input');

  let usersList = [];
  let rolesList = [];
  let editingUserId = null;
  let resettingUserId = null;

  async function loadRolesOptions() {
    try {
      const res = await apiRequest('/api/roles');
      rolesList = res.data || [];
    } catch {
      rolesList = [];
    }
    uRoleId.innerHTML = rolesList
      .map((r) => `<option value="${r.id}">${escapeHtml(r.name)} (${escapeHtml(r.code)})</option>`)
      .join('');
  }

  function renderTable() {
    const { currentUser } = getContext();
    const canUpdate = hasPermission(currentUser, 'user.update');
    const canDelete = hasPermission(currentUser, 'user.delete');

    if (usersList.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-cell">Chưa có người dùng nào</td></tr>';
      return;
    }

    tbody.innerHTML = usersList
      .map((u) => {
        const statusBadge = u.is_active
          ? '<span class="badge badge-success">Hoạt động</span>'
          : '<span class="badge badge-danger">Đã khóa</span>';
        const lockLabel = u.is_active ? 'Khóa' : 'Mở khóa';

        return `
          <tr>
            <td>${u.id}</td>
            <td><strong>${escapeHtml(u.username)}</strong></td>
            <td>${escapeHtml(u.full_name)}</td>
            <td>${escapeHtml(u.email || '—')}</td>
            <td><span class="badge badge-primary">${escapeHtml(u.role_name)}</span></td>
            <td>${statusBadge}</td>
            <td>
              <div class="row-actions">
                ${
                  canUpdate
                    ? `<button type="button" class="btn btn-sm" data-u-edit="${u.id}">Sửa</button>
                       <button type="button" class="btn btn-sm" data-u-toggle="${u.id}">${lockLabel}</button>
                       <button type="button" class="btn btn-sm" data-u-pw="${u.id}">Đổi MK</button>`
                    : '<span style="color:var(--text-muted);font-size:12px;">Chỉ xem</span>'
                }
                ${
                  canDelete
                    ? `<button type="button" class="btn btn-danger btn-sm" data-u-del="${u.id}">Xóa</button>`
                    : ''
                }
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  async function load() {
    const { currentUser } = getContext();
    if (!hasPermission(currentUser, 'user.read')) return;

    try {
      const [usersRes] = await Promise.all([apiRequest('/api/users'), loadRolesOptions()]);
      usersList = usersRes.data || [];
      renderTable();
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="7" class="empty-cell">${escapeHtml(err.message)}</td></tr>`;
    }
  }

  async function openCreateModal() {
    await loadRolesOptions();
    editingUserId = null;
    userModalTitle.textContent = 'Thêm người dùng mới';
    userFormError.classList.add('hidden');
    uUsername.value = '';
    uUsername.disabled = false;
    uPasswordGroup.classList.remove('hidden');
    uPassword.value = '';
    uPassword.required = true;
    uFullName.value = '';
    uEmail.value = '';
    if (rolesList.length > 0) uRoleId.value = String(rolesList[0].id);
    openModal('user-modal');
    uUsername.focus();
  }

  async function openEditModal(user) {
    await loadRolesOptions();
    editingUserId = user.id;
    userModalTitle.textContent = `Cập nhật tài khoản: ${user.username}`;
    userFormError.classList.add('hidden');
    uUsername.value = user.username;
    uUsername.disabled = true;
    uPasswordGroup.classList.add('hidden');
    uPassword.value = '';
    uPassword.required = false;
    uFullName.value = user.full_name;
    uEmail.value = user.email || '';
    uRoleId.value = String(user.role_id);
    openModal('user-modal');
    uFullName.focus();
  }

  addBtn.addEventListener('click', openCreateModal);

  userForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    userFormError.classList.add('hidden');

    const payload = {
      full_name: uFullName.value.trim(),
      email: uEmail.value.trim(),
      role_id: Number(uRoleId.value),
    };

    try {
      if (editingUserId) {
        await apiRequest(`/api/users/${editingUserId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Cập nhật người dùng thành công');
      } else {
        payload.username = uUsername.value.trim();
        payload.password = uPassword.value;
        await apiRequest('/api/users', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Tạo tài khoản mới thành công');
      }
      closeModal('user-modal');
      await load();
      await getContext().refreshMe();
    } catch (err) {
      userFormError.textContent = err.errors?.[0]?.message || err.message;
      userFormError.classList.remove('hidden');
    }
  });

  passwordForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    pwFormError.classList.add('hidden');
    try {
      await apiRequest(`/api/users/${resettingUserId}`, {
        method: 'PUT',
        body: JSON.stringify({ password: pwNewInput.value }),
      });
      closeModal('password-modal');
      showToast('Đã đặt lại mật khẩu thành công');
    } catch (err) {
      pwFormError.textContent = err.errors?.[0]?.message || err.message;
      pwFormError.classList.remove('hidden');
    }
  });

  tbody.addEventListener('click', async (e) => {
    const editId = e.target.closest('[data-u-edit]')?.getAttribute('data-u-edit');
    if (editId) {
      const user = usersList.find((u) => u.id === Number(editId));
      if (user) openEditModal(user);
      return;
    }

    const toggleId = e.target.closest('[data-u-toggle]')?.getAttribute('data-u-toggle');
    if (toggleId) {
      const user = usersList.find((u) => u.id === Number(toggleId));
      if (!user) return;
      try {
        await apiRequest(`/api/users/${user.id}`, {
          method: 'PUT',
          body: JSON.stringify({ is_active: !user.is_active }),
        });
        showToast(user.is_active ? `Đã khóa tài khoản ${user.username}` : `Đã mở khóa ${user.username}`);
        await load();
      } catch (err) {
        showToast(err.message, 'error');
      }
      return;
    }

    const pwId = e.target.closest('[data-u-pw]')?.getAttribute('data-u-pw');
    if (pwId) {
      const user = usersList.find((u) => u.id === Number(pwId));
      if (!user) return;
      resettingUserId = user.id;
      pwUserLabel.textContent = `Tài khoản: ${user.username} (${user.full_name})`;
      pwFormError.classList.add('hidden');
      pwNewInput.value = '';
      openModal('password-modal');
      pwNewInput.focus();
      return;
    }

    const delId = e.target.closest('[data-u-del]')?.getAttribute('data-u-del');
    if (delId) {
      const user = usersList.find((u) => u.id === Number(delId));
      if (!user) return;
      getContext().openConfirm({
        title: 'Xóa người dùng',
        message: `Bạn có chắc muốn xóa tài khoản "${user.username}" (${user.full_name})?`,
        onConfirm: async () => {
          await apiRequest(`/api/users/${user.id}`, { method: 'DELETE' });
          showToast(`Đã xóa người dùng ${user.username}`);
          await load();
        },
      });
    }
  });

  return { load };
}
