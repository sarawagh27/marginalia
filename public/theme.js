// Applies the saved theme before first paint. External file because the CSP blocks inline scripts.
try {
  var theme = JSON.parse(localStorage.getItem('cr:settings')).theme
  if (theme) document.documentElement.dataset.theme = theme
} catch {
  // First visit or storage unavailable: keep the default paper theme
}
