// Synchronous pre-paint boot guard: prevents intro flash on reloads within the same tab
// while keeping full CSP script-src 'self' compliance (zero inline scripts).
try {
  if (sessionStorage.getItem('avante_intro_seen') === '1') {
    document.documentElement.classList.add('avante-skip-intro');
  }
  var savedTheme = localStorage.getItem('avante_theme');
  if (savedTheme === 'night' || savedTheme === 'dark' || savedTheme === 'daylight') {
    document.documentElement.setAttribute('data-theme', savedTheme === 'dark' ? 'night' : savedTheme);
  }
} catch (_) {
  // Ignore storage restrictions
}
