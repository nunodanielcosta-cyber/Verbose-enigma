// Resumo da semana: o que se gastou, o que se deitou fora e o que vem aí.
import { h, icon, fmtMoney, prefs } from '../ui.js';
import { store } from '../store.js';
import { weeklySummary, todayISO, addDays } from '../domain.js';

export const weekId = (iso = todayISO()) => { const d = new Date(iso + 'T00:00:00'); return addDays(iso, -((d.getDay() + 6) % 7)); }; // segunda-feira

export function summary() {
  return weeklySummary({ events: store.all('events'), products: store.all('products'), prices: store.all('prices'), warnDays: prefs.get('warnDays', 5) });
}

/** Frases curtas do resumo (também usadas na notificação). */
export function summaryLines(s) {
  const diff = s.spentBefore ? s.spent - s.spentBefore : 0;
  return [
    `🛒 ${s.spent ? fmtMoney(s.spent) : 'Nada'} em compras${s.buys ? ` (${s.buys} registos)` : ''}${s.spentBefore ? ` — ${diff <= 0 ? 'menos' : 'mais'} ${fmtMoney(Math.abs(diff))} que na semana anterior` : ''}`,
    s.wasted.length ? `🗑️ Deitado fora: ${s.wasted.slice(0, 4).join(', ')}${s.wastedValue ? ` (≈ ${fmtMoney(s.wastedValue)})` : ''}` : '👏 Nada deitado fora',
    s.topUsed.length && `🍽️ Mais usados: ${s.topUsed.join(', ')}`,
    s.expiringSoon && `⏰ ${s.expiringSoon} produto(s) a expirar em breve`,
    s.low && `📝 ${s.low} produto(s) no mínimo — já estão na lista`,
  ].filter(Boolean);
}

export function summaryCard({ dismissible = false, onDismiss } = {}) {
  const s = summary();
  return h('div', { class: 'card pad stack sm summary' },
    h('div', { class: 'row between' }, h('div', { class: 'strong' }, icon('chart', 16), ' Últimos 7 dias'),
      dismissible && h('button', { class: 'link small', onclick: () => { prefs.set('summary.seen', weekId()); onDismiss?.(); } }, 'Visto')),
    ...summaryLines(s).map((l) => h('div', { class: 'small' }, l)),
    s.people.length > 1 && h('div', { class: 'muted small' }, `Quem mexeu na despensa: ${s.people.join(', ')}`));
}

/** No Início: mostra o resumo uma vez por semana (segunda a quarta), até carregar em "Visto". */
export function showWeeklyOnHome() {
  const dow = (new Date().getDay() + 6) % 7;
  return dow <= 2 && prefs.get('summary.seen', '') !== weekId() && store.all('events').length > 0;
}
