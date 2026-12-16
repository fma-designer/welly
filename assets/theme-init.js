// Aplica o tema antes de pintar, para não haver flash. Lima por omissão.
var t = 'lima';
try { t = localStorage.getItem('welly-theme-v3') || 'lima'; } catch (e) {}
document.documentElement.classList.toggle('dark', t === 'lima-escuro' || t === 'dark' || t === 'azul');
document.documentElement.classList.add('theme-lima');
