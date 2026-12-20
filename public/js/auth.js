import { apiRequest, getToken, setToken, clearToken } from './api.js';

const form = document.getElementById('login-form');
const errorBox = document.getElementById('login-error');
const usernameInput = document.getElementById('username');
const passwordInput = document.getElementById('password');
const submitBtn = document.getElementById('login-submit');

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.classList.remove('hidden');
}

function hideError() {
  errorBox.textContent = '';
  errorBox.classList.add('hidden');
}

async function checkExistingSession() {
  const token = getToken();
  if (!token) return;
  try {
    await apiRequest('/api/auth/me');
    window.location.href = '/';
  } catch {
    clearToken();
  }
}

document.querySelectorAll('.demo-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    usernameInput.value = btn.dataset.user || '';
    passwordInput.value = btn.dataset.pass || '';
    hideError();
    usernameInput.focus();
  });
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  hideError();
  submitBtn.disabled = true;

  try {
    const res = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        username: usernameInput.value.trim(),
        password: passwordInput.value,
      }),
    });
    setToken(res.data.token);
    window.location.href = '/';
  } catch (err) {
    showError(err.message || 'Đăng nhập thất bại');
  } finally {
    submitBtn.disabled = false;
  }
});

checkExistingSession();
