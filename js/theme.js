// Tema claro/escuro escolhido em Mais → Definições (por omissão segue o telemóvel).
import { prefs } from './ui.js';

export function applyTheme() {
  const t = prefs.get('theme', '');
  if (t) document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
}
