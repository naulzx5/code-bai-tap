import {
  apiRequest,
  downloadAuthorizedFile,
  escapeHtml,
  openModal,
  closeModal,
  showToast,
} from './api.js';
import { hasPermission } from './permissions.js';

const STORAGE_COLUMNS_KEY = 'qlsv_visible_columns';

const ALL_COLUMNS = [
  { key: 'avatar_url', label: 'Ảnh', defaultVisible: true },
  { key: 'student_code', label: 'Mã SV', defaultVisible: true },
  { key: 'full_name', label: 'Họ tên', defaultVisible: true },
  { key: 'class_name', label: 'Lớp', defaultVisible: true },
  { key: 'major', label: 'Ngành', defaultVisible: true },
  { key: 'gender', label: 'Giới tính', defaultVisible: true },
  { key: 'dob', label: 'Ngày sinh', defaultVisible: false },
  { key: 'email', label: 'Email', defaultVisible: true },
  { key: 'phone', label: 'SĐT', defaultVisible: true },
  { key: 'notes', label: 'Ghi chú', defaultVisible: false },
];

function getDefaultColumns() {
  return ALL_COLUMNS.filter((c) => c.defaultVisible).map((c) => c.key);
}

function loadSavedColumns() {
  try {
    const raw = localStorage.getItem(STORAGE_COLUMNS_KEY);
    if (!raw) return getDefaultColumns();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return getDefaultColumns();
    const valid = parsed.filter((key) => ALL_COLUMNS.some((c) => c.key === key));
    return valid.length > 0 ? valid : getDefaultColumns();
  } catch {
    return getDefaultColumns();
  }
}

export function createStudentsController(getContext) {
  const thead = document.getElementById('students-thead');
  const tbody = document.getElementById('students-tbody');
  const paginationEl = document.getElementById('student-pagination');
  const totalInfoEl = document.getElementById('student-total-info');
  const pageSizeSelect = document.getElementById('student-page-size');
  const searchInput = document.getElementById('student-search');
  const clearSearchBtn = document.getElementById('btn-clear-search');
  const selectionSummaryEl = document.getElementById('selection-summary');

  const btnAdd = document.getElementById('btn-add-student');
  const btnView = document.getElementById('btn-view-student');
  const btnEdit = document.getElementById('btn-edit-student');
  const btnCopy = document.getElementById('btn-copy-student');
  const btnDelete = document.getElementById('btn-delete-student');
  const btnImport = document.getElementById('btn-import-student');
  const btnExport = document.getElementById('btn-export-student');
  const btnColumns = document.getElementById('btn-columns');

  // Student Modal
  const studentModalTitle = document.getElementById('student-modal-title');
  const studentForm = document.getElementById('student-form');
  const studentFormAlert = document.getElementById('student-form-alert');
  const studentFormSubmit = document.getElementById('student-form-submit');
  const avatarInput = document.getElementById('student-avatar-input');
  const avatarPreview = document.getElementById('student-avatar-preview');
  const avatarEmpty = document.getElementById('student-avatar-empty');
  const btnRemoveAvatar = document.getElementById('btn-remove-avatar');
  const avatarHint = document.getElementById('student-avatar-hint');

  // Import Modal
  const importForm = document.getElementById('import-form');
  const importFileInput = document.getElementById('import-file-input');
  const importErrorsBox = document.getElementById('import-errors-box');
  const importSubmitBtn = document.getElementById('import-submit-btn');

  // Columns Modal
  const columnsCheckboxes = document.getElementById('columns-checkboxes');
  const resetColumnsBtn = document.getElementById('btn-reset-columns');

  let state = {
    page: 1,
    pageSize: 10,
    q: '',
    total: 0,
    totalPages: 1,
    items: [],
    selectedIds: new Set(),
    visibleColumns: loadSavedColumns(),
    modalMode: 'create', // 'create' | 'edit' | 'view'
    editingId: null,
    removeAvatar: false,
    previewObjectUrl: null,
  };

  let searchTimer = null;

  function clearFieldErrors() {
    studentFormAlert.classList.add('hidden');
    studentFormAlert.textContent = '';
    studentForm.querySelectorAll('.field-error').forEach((el) => {
      el.textContent = '';
    });
  }

  function applyFieldErrors(errors, fallbackMessage) {
    if (Array.isArray(errors) && errors.length > 0) {
      let unmapped = [];
      for (const err of errors) {
        const target = studentForm.querySelector(`[data-error-for="${err.field}"]`);
        if (target) {
          target.textContent = err.message;
        } else {
          unmapped.push(err.message);
        }
      }
      if (unmapped.length > 0) {
        studentFormAlert.textContent = unmapped.join('; ');
        studentFormAlert.classList.remove('hidden');
      }
    } else if (fallbackMessage) {
      studentFormAlert.textContent = fallbackMessage;
      studentFormAlert.classList.remove('hidden');
    }
  }

  function updateToolbarState() {
    const count = state.selectedIds.size;
    selectionSummaryEl.textContent =
      count === 0 ? 'Chưa chọn dòng nào' : `Đang chọn ${count} sinh viên`;

    btnView.disabled = count !== 1;
    btnEdit.disabled = count !== 1;
    btnCopy.disabled = count === 0;
    btnDelete.disabled = count === 0;
  }

  function getSelectedSingleStudent() {
    if (state.selectedIds.size !== 1) return null;
    const [id] = [...state.selectedIds];
    return state.items.find((item) => item.id === id) || null;
  }

  function renderAvatarCell(student) {
    if (student.avatar_url && student.avatar_url.startsWith('/uploads/')) {
      return `<img class="avatar-thumb" src="${escapeHtml(student.avatar_url)}" alt="${escapeHtml(student.full_name)}" />`;
    }
    const parts = String(student.full_name || 'SV').trim().split(/\s+/);
    const initials = parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : String(student.full_name || 'SV').slice(0, 2).toUpperCase();
    return `<span class="avatar-placeholder">${escapeHtml(initials)}</span>`;
  }

  function renderTable() {
    const { currentUser } = getContext();
    const canRead = hasPermission(currentUser, 'student.read');
    const canUpdate = hasPermission(currentUser, 'student.update');
    const canCreate = hasPermission(currentUser, 'student.create');
    const canDelete = hasPermission(currentUser, 'student.delete');

    const visibleCols = ALL_COLUMNS.filter((c) => state.visibleColumns.includes(c.key));
    const allChecked =
      state.items.length > 0 && state.items.every((item) => state.selectedIds.has(item.id));

    thead.innerHTML = `
      <tr>
        <th style="width: 40px;">
          <input type="checkbox" id="select-all-students" ${allChecked ? 'checked' : ''} aria-label="Chọn tất cả trang này" />
        </th>
        ${visibleCols.map((c) => `<th>${escapeHtml(c.label)}</th>`).join('')}
        <th>Thao tác</th>
      </tr>
    `;

    const selectAllCb = document.getElementById('select-all-students');
    if (selectAllCb) {
      selectAllCb.addEventListener('change', () => {
        if (selectAllCb.checked) {
          state.items.forEach((item) => state.selectedIds.add(item.id));
        } else {
          state.items.forEach((item) => state.selectedIds.delete(item.id));
        }
        renderTable();
      });
    }

    if (state.items.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${visibleCols.length + 2}" class="empty-cell">Không có dữ liệu sinh viên phù hợp</td></tr>`;
      updateToolbarState();
      return;
    }

    tbody.innerHTML = state.items
      .map((student) => {
        const isSelected = state.selectedIds.has(student.id);
        const cells = visibleCols
          .map((col) => {
            if (col.key === 'avatar_url') {
              return `<td>${renderAvatarCell(student)}</td>`;
            }
            if (col.key === 'student_code') {
              return `<td><strong>${escapeHtml(student.student_code)}</strong></td>`;
            }
            return `<td>${escapeHtml(student[col.key] || '—')}</td>`;
          })
          .join('');

        return `
          <tr class="${isSelected ? 'selected-row' : ''}" data-row-id="${student.id}">
            <td>
              <input type="checkbox" class="row-checkbox" data-id="${student.id}" ${isSelected ? 'checked' : ''} />
            </td>
            ${cells}
            <td>
              <div class="row-actions">
                ${canRead ? `<button type="button" class="btn btn-sm" data-action="view" data-id="${student.id}">Xem</button>` : ''}
                ${canUpdate ? `<button type="button" class="btn btn-sm" data-action="edit" data-id="${student.id}">Sửa</button>` : ''}
                ${canCreate ? `<button type="button" class="btn btn-sm" data-action="copy" data-id="${student.id}">Sao chép</button>` : ''}
                ${canDelete ? `<button type="button" class="btn btn-danger btn-sm" data-action="delete" data-id="${student.id}">Xóa</button>` : ''}
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    updateToolbarState();
  }

  function renderPagination() {
    const { page, pageSize, total, totalPages } = state;
    if (total === 0) {
      totalInfoEl.textContent = 'Tổng: 0 bản ghi';
    } else {
      const start = (page - 1) * pageSize + 1;
      const end = Math.min(page * pageSize, total);
      totalInfoEl.textContent = `Hiển thị ${start}–${end} / tổng ${total} sinh viên`;
    }

    const buttons = [];
    buttons.push(
      `<button type="button" class="btn btn-sm" data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>‹ Trước</button>`
    );

    const startPage = Math.max(1, page - 2);
    const endPage = Math.min(totalPages, page + 2);
    for (let p = startPage; p <= endPage; p += 1) {
      buttons.push(
        `<button type="button" class="btn btn-sm ${p === page ? 'btn-primary' : ''}" data-page="${p}">${p}</button>`
      );
    }

    buttons.push(
      `<button type="button" class="btn btn-sm" data-page="${page + 1}" ${page >= totalPages ? 'disabled' : ''}>Sau ›</button>`
    );

    paginationEl.innerHTML = buttons.join('');
  }

  async function load({ keepSelection = false } = {}) {
    const { currentUser } = getContext();
    if (!hasPermission(currentUser, 'student.read')) return;

    if (!keepSelection) {
      state.selectedIds.clear();
    }

    try {
      const params = new URLSearchParams({
        page: String(state.page),
        pageSize: String(state.pageSize),
      });
      if (state.q.trim()) {
        params.set('q', state.q.trim());
      }
      const res = await apiRequest(`/api/students?${params.toString()}`);
      state.items = res.data || [];
      state.total = res.meta?.total ?? state.items.length;
      state.totalPages = res.meta?.totalPages ?? 1;
      if (state.page > state.totalPages) {
        state.page = state.totalPages;
        return load({ keepSelection });
      }

      // Prune selection IDs no longer in current dataset page
      const pageIdSet = new Set(state.items.map((i) => i.id));
      for (const id of [...state.selectedIds]) {
        if (!pageIdSet.has(id)) state.selectedIds.delete(id);
      }

      renderTable();
      renderPagination();
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="12" class="empty-cell">${escapeHtml(err.message)}</td></tr>`;
    }
  }

  function setAvatarPreview(url) {
    if (state.previewObjectUrl) {
      URL.revokeObjectURL(state.previewObjectUrl);
      state.previewObjectUrl = null;
    }

    if (url) {
      avatarPreview.src = url;
      avatarPreview.classList.remove('hidden');
      avatarEmpty.classList.add('hidden');
      if (state.modalMode !== 'view') {
        btnRemoveAvatar.classList.remove('hidden');
      }
    } else {
      avatarPreview.src = '';
      avatarPreview.classList.add('hidden');
      avatarEmpty.classList.remove('hidden');
      btnRemoveAvatar.classList.add('hidden');
    }
  }

  function setFormDisabled(disabled) {
    studentForm.querySelectorAll('input, select, textarea').forEach((el) => {
      if (el.id === 'student-avatar-input') {
        el.classList.toggle('hidden', disabled);
      } else {
        el.disabled = disabled;
      }
    });
    studentFormSubmit.classList.toggle('hidden', disabled);
    avatarHint.classList.toggle('hidden', disabled);
    if (disabled) {
      btnRemoveAvatar.classList.add('hidden');
    }
  }

  function openStudentModal(mode, student = null) {
    state.modalMode = mode;
    state.editingId = student ? student.id : null;
    state.removeAvatar = false;
    clearFieldErrors();
    avatarInput.value = '';

    const fields = [
      'student_code',
      'full_name',
      'class_name',
      'major',
      'gender',
      'dob',
      'email',
      'phone',
      'notes',
    ];
    for (const key of fields) {
      const el = document.getElementById(`f-${key}`);
      if (el) el.value = student ? student[key] || '' : '';
    }

    if (mode === 'create') {
      studentModalTitle.textContent = 'Thêm sinh viên mới';
      setFormDisabled(false);
      setAvatarPreview(null);
    } else if (mode === 'edit') {
      studentModalTitle.textContent = `Cập nhật sinh viên: ${student.student_code}`;
      setFormDisabled(false);
      setAvatarPreview(student.avatar_url || null);
    } else {
      studentModalTitle.textContent = `Chi tiết sinh viên: ${student.student_code}`;
      setFormDisabled(true);
      setAvatarPreview(student.avatar_url || null);
    }

    openModal('student-modal');
    if (mode !== 'view') {
      document.getElementById('f-student_code').focus();
    }
  }

  async function openViewById(id) {
    try {
      const res = await apiRequest(`/api/students/${id}`);
      openStudentModal('view', res.data);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function openEditById(id) {
    try {
      const res = await apiRequest(`/api/students/${id}`);
      openStudentModal('edit', res.data);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function confirmAndDeleteIds(ids) {
    if (!ids || ids.length === 0) return;
    const msg =
      ids.length === 1
        ? 'Bạn có chắc muốn xóa sinh viên đã chọn không?'
        : `Bạn có chắc muốn xóa ${ids.length} sinh viên đã chọn không? (Thao tác chạy trong giao dịch toàn phần)`;

    getContext().openConfirm({
      title: 'Xác nhận xóa sinh viên',
      message: msg,
      onConfirm: async () => {
        if (ids.length === 1) {
          await apiRequest(`/api/students/${ids[0]}`, { method: 'DELETE' });
          showToast('Đã xóa sinh viên');
        } else {
          const res = await apiRequest('/api/students/bulk-delete', {
            method: 'POST',
            body: JSON.stringify({ ids }),
          });
          showToast(res.message || `Đã xóa ${ids.length} sinh viên`);
        }
        state.selectedIds.clear();
        await load();
      },
    });
  }

  async function copyIds(ids) {
    if (!ids || ids.length === 0) return;
    try {
      const res = await apiRequest('/api/students/bulk-copy', {
        method: 'POST',
        body: JSON.stringify({ ids }),
      });
      showToast(res.message || `Đã sao chép ${ids.length} sinh viên`);
      state.page = 1;
      await load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function renderColumnsModal() {
    columnsCheckboxes.innerHTML = ALL_COLUMNS.map((col) => {
      const checked = state.visibleColumns.includes(col.key) ? 'checked' : '';
      return `
        <label class="checkbox-label">
          <input type="checkbox" class="col-toggle-cb" value="${col.key}" ${checked} />
          <span>${escapeHtml(col.label)}</span>
        </label>
      `;
    }).join('');
  }

  function openColumnsModal() {
    renderColumnsModal();
    openModal('columns-modal');
  }

  function openImportModal() {
    importFileInput.value = '';
    importErrorsBox.classList.add('hidden');
    importErrorsBox.innerHTML = '';
    openModal('import-modal');
  }

  function openExportModal() {
    openModal('export-modal');
  }

  // Event Listeners
  avatarInput.addEventListener('change', () => {
    const file = avatarInput.files?.[0];
    const errorEl = studentForm.querySelector('[data-error-for="avatar"]');
    if (errorEl) errorEl.textContent = '';

    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      if (errorEl) errorEl.textContent = 'Kích thước ảnh tối đa là 5 MB';
      avatarInput.value = '';
      return;
    }
    state.removeAvatar = false;
    const objectUrl = URL.createObjectURL(file);
    setAvatarPreview(objectUrl);
    state.previewObjectUrl = objectUrl;
  });

  btnRemoveAvatar.addEventListener('click', () => {
    avatarInput.value = '';
    state.removeAvatar = true;
    setAvatarPreview(null);
  });

  studentForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (state.modalMode === 'view') return;
    clearFieldErrors();

    const fd = new FormData();
    const fields = [
      'student_code',
      'full_name',
      'class_name',
      'major',
      'gender',
      'dob',
      'email',
      'phone',
      'notes',
    ];
    for (const key of fields) {
      fd.append(key, document.getElementById(`f-${key}`).value.trim());
    }
    if (avatarInput.files?.[0]) {
      fd.append('avatar', avatarInput.files[0]);
    } else if (state.removeAvatar) {
      fd.append('remove_avatar', 'true');
    }

    studentFormSubmit.disabled = true;
    try {
      if (state.modalMode === 'create') {
        await apiRequest('/api/students', { method: 'POST', body: fd });
        showToast('Thêm sinh viên thành công');
        state.page = 1;
      } else {
        await apiRequest(`/api/students/${state.editingId}`, { method: 'PUT', body: fd });
        showToast('Cập nhật sinh viên thành công');
      }
      closeModal('student-modal');
      await load({ keepSelection: state.modalMode === 'edit' });
    } catch (err) {
      applyFieldErrors(err.errors, err.message);
    } finally {
      studentFormSubmit.disabled = false;
    }
  });

  tbody.addEventListener('change', (e) => {
    if (!e.target.classList.contains('row-checkbox')) return;
    const id = Number(e.target.getAttribute('data-id'));
    if (e.target.checked) {
      state.selectedIds.add(id);
    } else {
      state.selectedIds.delete(id);
    }
    renderTable();
  });

  tbody.addEventListener('click', (e) => {
    const actionBtn = e.target.closest('[data-action]');
    if (actionBtn) {
      const action = actionBtn.getAttribute('data-action');
      const id = Number(actionBtn.getAttribute('data-id'));
      if (action === 'view') openViewById(id);
      if (action === 'edit') openEditById(id);
      if (action === 'copy') copyIds([id]);
      if (action === 'delete') confirmAndDeleteIds([id]);
      return;
    }

    if (e.target.closest('input[type="checkbox"]')) return;
    const row = e.target.closest('tr[data-row-id]');
    if (!row) return;
    const id = Number(row.getAttribute('data-row-id'));
    if (state.selectedIds.has(id)) {
      state.selectedIds.delete(id);
    } else {
      state.selectedIds.add(id);
    }
    renderTable();
  });

  paginationEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-page]');
    if (!btn || btn.disabled) return;
    state.page = Number(btn.getAttribute('data-page'));
    load();
  });

  pageSizeSelect.addEventListener('change', () => {
    state.pageSize = Number(pageSizeSelect.value) || 10;
    state.page = 1;
    load();
  });

  searchInput.addEventListener('input', () => {
    clearSearchBtn.classList.toggle('hidden', searchInput.value.trim() === '');
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.q = searchInput.value;
      state.page = 1;
      load();
    }, 250);
  });

  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    clearSearchBtn.classList.add('hidden');
    state.q = '';
    state.page = 1;
    load();
  });

  btnAdd.addEventListener('click', () => openStudentModal('create'));
  btnView.addEventListener('click', () => {
    const item = getSelectedSingleStudent();
    if (item) openViewById(item.id);
  });
  btnEdit.addEventListener('click', () => {
    const item = getSelectedSingleStudent();
    if (item) openEditById(item.id);
  });
  btnCopy.addEventListener('click', () => copyIds([...state.selectedIds]));
  btnDelete.addEventListener('click', () => confirmAndDeleteIds([...state.selectedIds]));
  btnImport.addEventListener('click', openImportModal);
  btnExport.addEventListener('click', openExportModal);
  btnColumns.addEventListener('click', openColumnsModal);

  // Import template download & submit
  document.querySelectorAll('[data-template-format]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const fmt = btn.getAttribute('data-template-format');
      try {
        await downloadAuthorizedFile(
          `/api/students/template?format=${encodeURIComponent(fmt)}`,
          `mau-nhap-sinh-vien.${fmt}`
        );
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  importForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    importErrorsBox.classList.add('hidden');
    importErrorsBox.innerHTML = '';

    const file = importFileInput.files?.[0];
    if (!file) {
      importErrorsBox.textContent = 'Vui lòng chọn file .xlsx, .json hoặc .xml';
      importErrorsBox.classList.remove('hidden');
      return;
    }

    const fd = new FormData();
    fd.append('file', file);
    importSubmitBtn.disabled = true;

    try {
      const res = await apiRequest('/api/students/import', {
        method: 'POST',
        body: fd,
      });
      closeModal('import-modal');
      showToast(res.message || 'Nhập dữ liệu thành công');
      state.page = 1;
      await load();
    } catch (err) {
      if (Array.isArray(err.errors) && err.errors.length > 0) {
        const listHtml = err.errors
          .map(
            (item) =>
              `<li>Dòng <strong>${escapeHtml(item.row ?? '?')}</strong> · trường <code>${escapeHtml(
                item.field || '—'
              )}</code>: ${escapeHtml(item.message)}</li>`
          )
          .join('');
        importErrorsBox.innerHTML = `<strong>${escapeHtml(err.message)}</strong><ul>${listHtml}</ul>`;
      } else {
        importErrorsBox.textContent = err.message;
      }
      importErrorsBox.classList.remove('hidden');
    } finally {
      importSubmitBtn.disabled = false;
    }
  });

  // Export format buttons
  document.querySelectorAll('[data-export-format]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const fmt = btn.getAttribute('data-export-format');
      const params = new URLSearchParams({ format: fmt });
      if (state.q.trim()) params.set('q', state.q.trim());

      try {
        await downloadAuthorizedFile(
          `/api/students/export?${params.toString()}`,
          `danh-sach-sinh-vien.${fmt}`
        );
        closeModal('export-modal');
        showToast(`Đã xuất file ${fmt.toUpperCase()}`);
      } catch (err) {
        showToast(err.message, 'error');
      }
    });
  });

  // Columns modal toggle & reset
  columnsCheckboxes.addEventListener('change', () => {
    const selected = [...columnsCheckboxes.querySelectorAll('.col-toggle-cb:checked')].map(
      (cb) => cb.value
    );
    if (selected.length === 0) {
      showToast('Phải giữ ít nhất một cột hiển thị', 'error');
      renderColumnsModal();
      return;
    }
    state.visibleColumns = selected;
    localStorage.setItem(STORAGE_COLUMNS_KEY, JSON.stringify(selected));
    renderTable();
  });

  resetColumnsBtn.addEventListener('click', () => {
    state.visibleColumns = getDefaultColumns();
    localStorage.setItem(STORAGE_COLUMNS_KEY, JSON.stringify(state.visibleColumns));
    renderColumnsModal();
    renderTable();
    showToast('Đã khôi phục cột mặc định');
  });

  // Shortcut helpers exposed to main.js
  function triggerShortcut(code) {
    const { currentUser } = getContext();
    if (code === 'KeyQ') {
      searchInput.focus();
      searchInput.select();
      return true;
    }
    if (code === 'KeyN' && hasPermission(currentUser, 'student.create')) {
      openStudentModal('create');
      return true;
    }
    if (code === 'KeyV' && hasPermission(currentUser, 'student.read')) {
      const item = getSelectedSingleStudent();
      if (item) openViewById(item.id);
      else showToast('Vui lòng chọn đúng 1 sinh viên để xem', 'info');
      return true;
    }
    if (code === 'KeyU' && hasPermission(currentUser, 'student.update')) {
      const item = getSelectedSingleStudent();
      if (item) openEditById(item.id);
      else showToast('Vui lòng chọn đúng 1 sinh viên để sửa', 'info');
      return true;
    }
    if (code === 'KeyC' && hasPermission(currentUser, 'student.create')) {
      if (state.selectedIds.size > 0) copyIds([...state.selectedIds]);
      else showToast('Vui lòng chọn ít nhất 1 sinh viên để sao chép', 'info');
      return true;
    }
    if (code === 'KeyX' && hasPermission(currentUser, 'student.delete')) {
      if (state.selectedIds.size > 0) confirmAndDeleteIds([...state.selectedIds]);
      else showToast('Vui lòng chọn ít nhất 1 sinh viên để xóa', 'info');
      return true;
    }
    if (code === 'KeyI' && hasPermission(currentUser, 'student.import')) {
      openImportModal();
      return true;
    }
    if (code === 'KeyE' && hasPermission(currentUser, 'student.export')) {
      openExportModal();
      return true;
    }
    if (code === 'KeyK') {
      openColumnsModal();
      return true;
    }
    return false;
  }

  return {
    load,
    triggerShortcut,
  };
}
