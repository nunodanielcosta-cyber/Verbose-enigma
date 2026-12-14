// Contar o stock: passa pelos produtos um a um (por local) para acertar quantidades — ideal na primeira vez e uma vez por mês.
import { h, icon, sheet, toast, fmtQty, stepper, prefs } from '../ui.js';
import { store } from '../store.js';
import { thumb } from './product.js';

export function openCount() {
  const all = store.all('products');
  const locs = [...new Set(all.map((p) => p.location).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt'));
  sheet('Contar o stock', (close) => {
    const box = h('div', { class: 'stack' });
    const start = (loc) => {
      prefs.set('count.loc', loc);
      const list = all.filter((p) => !loc || p.location === loc).sort((a, b) => (a.location || '').localeCompare(b.location || '', 'pt') || a.name.localeCompare(b.name, 'pt'));
      if (!list.length) return toast('Não há produtos nesse local');
      run(list);
    };
    // 1) escolher o local
    box.replaceChildren(
      h('p', { class: 'muted' }, 'Abre o armário, o frigorífico ou o congelador e confirma produto a produto. Só muda o que estiver diferente.'),
      h('div', { class: 'pick-list' },
        h('button', { class: 'pick', onclick: () => start('') }, h('span', { class: 'grow strong' }, '📦 Tudo'), h('span', { class: 'muted' }, all.length)),
        locs.map((l) => h('button', { class: 'pick', onclick: () => start(l) }, h('span', { class: 'grow strong' }, '📍 ' + l), h('span', { class: 'muted' }, all.filter((p) => p.location === l).length)))));

    // 2) um produto de cada vez
    function run(list) {
      let i = 0;
      let changed = 0;
      const draw = () => {
        if (i >= list.length) return finish();
        const p = store.get('products', list[i].id) || list[i];
        let qty = Number(p.qty) || 0;
        const qBox = h('div', { class: 'count-qty' });
        const drawQ = () => qBox.replaceChildren(stepper(qty, (v) => { qty = Math.max(0, v); drawQ(); }, { step: ['kg', 'L'].includes(p.unit) ? 0.25 : ['g', 'ml'].includes(p.unit) ? 100 : 1, label: p.unit }));
        drawQ();
        const next = () => {
          const diff = +(qty - (Number(p.qty) || 0)).toFixed(3);
          if (diff) { store.changeQty(p, diff, 'adjust'); changed++; }
          i++;
          draw();
        };
        box.replaceChildren(
          h('div', { class: 'count-progress' }, h('i', { style: { width: (i / list.length) * 100 + '%' } })),
          h('div', { class: 'muted small center' }, `${i + 1} de ${list.length}${p.location ? ' · ' + p.location : ''}`),
          h('div', { class: 'count-card' }, thumb(p, 96), h('div', { class: 'count-name' }, p.name), p.brand && h('div', { class: 'muted' }, p.brand),
            h('div', { class: 'muted small' }, `A app tem ${fmtQty(p.qty)} ${p.unit}`)),
          qBox,
          h('div', { class: 'quick center' }, h('button', { class: 'pill', onclick: () => { qty = 0; drawQ(); } }, 'Acabou (0)')),
          h('div', { class: 'row-end' },
            i > 0 && h('button', { class: 'btn ghost', onclick: () => { i--; draw(); } }, icon('chevronL', 18), 'Anterior'),
            h('span', { class: 'grow' }),
            h('button', { class: 'btn primary', onclick: next }, icon('check', 18), 'Seguinte')));
      };
      const finish = () => box.replaceChildren(
        h('div', { class: 'empty' }, h('div', { class: 'empty-emoji' }, '✅'), h('h3', {}, 'Stock contado!'),
          h('p', {}, changed ? `${changed} produto(s) acertado(s). O que ficou abaixo do mínimo já está na lista de compras.` : 'Estava tudo certo.'),
          h('button', { class: 'btn primary', onclick: close }, 'Fechar')));
      draw();
    }
    return box;
  }, { full: true });
}
