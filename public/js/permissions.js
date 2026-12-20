export function hasPermission(user, permCode) {
  if (!user || !Array.isArray(user.permissions)) return false;
  return user.permissions.includes(permCode);
}

export function applyPermissionVisibility(user) {
  document.querySelectorAll('[data-perm]').forEach((el) => {
    const required = el.getAttribute('data-perm');
    if (hasPermission(user, required)) {
      el.classList.remove('hidden');
    } else {
      el.classList.add('hidden');
    }
  });
}
