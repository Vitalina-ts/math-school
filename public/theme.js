// Вибрана тема, а без вибору — як у системі. Перемикач: src/ui/ThemeButton.tsx.
;(function () {
  let theme = null
  try {
    theme = localStorage.getItem('theme')
  } catch {
    // Браузер заборонив сховище: лишається тема системи.
  }
  const dark =
    theme === 'dark' ||
    (theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark)
})()
