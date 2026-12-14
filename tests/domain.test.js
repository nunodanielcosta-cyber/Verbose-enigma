import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  shoppingList, convertToProduct, packsFor, parseVoice, findDate, parseGS1, parseReceipt,
  effectiveExpiry, expiryStatus, recipeStatus, suggestMinMax, bestMatch, addDays,
} from '../js/domain.js';

const P = (o) => ({ id: o.name, unit: 'un', qty: 0, min: 0, max: 0, ...o });

test('produto no mínimo vai para a lista com a quantidade até ao máximo', () => {
  const list = shoppingList({ products: [P({ name: 'Leite', qty: 2, min: 2, max: 6 }), P({ name: 'Arroz', qty: 3, min: 1, max: 3 })] });
  assert.equal(list.length, 1);
  assert.equal(list[0].name, 'Leite');
  assert.equal(list[0].qty, 4);
  assert.deepEqual(list[0].reasons, ['mínimo']);
});

test('produto sem mínimo/máximo não entra na lista mesmo esgotado', () => {
  assert.equal(shoppingList({ products: [P({ name: 'Canela', qty: 0 })] }).length, 0);
});

test('receitas planeadas: compra o que falta e repõe até ao máximo', () => {
  const products = [P({ name: 'Massa', unit: 'pacote', package_size: 500, package_unit: 'g', qty: 1, min: 1, max: 3 }), P({ name: 'Natas', unit: 'un', qty: 0 })];
  const recipes = [{ id: 'r', name: 'Carbonara', servings: 2, ingredients: [
    { product_id: 'Massa', qty: 500, unit: 'g' }, { product_id: 'Natas', qty: 1, unit: 'un' }, { name: 'Bacon', qty: 200, unit: 'g' }] }];
  const plan = [{ day: addDays(new Date().toISOString().slice(0, 10), 1), recipe_id: 'r', servings: 4, cooked: false }];
  const list = shoppingList({ products, recipes, plan });
  const by = Object.fromEntries(list.map((x) => [x.name, x]));
  assert.equal(by.Massa.qty, 4); // 1 em casa − 2 pacotes (4 pessoas) = −1 → repor até 3
  assert.deepEqual(by.Massa.reasons, ['mínimo', 'receitas']);
  assert.equal(by.Natas.qty, 2);
  assert.equal(by.Bacon.qty, 400);
});

test('conversões de unidades', () => {
  assert.equal(convertToProduct(200, 'g', { unit: 'kg' }), 0.2);
  assert.equal(convertToProduct(250, 'ml', { unit: 'pacote', package_size: 1, package_unit: 'L' }), 0.25);
  assert.equal(convertToProduct(2, 'un', { unit: 'un' }), 2);
  assert.equal(packsFor({ qty: 18, product: { unit: 'rolo', package_size: 12, package_unit: 'un' } }), 2);
  assert.equal(packsFor({ qty: 1.5, product: { unit: 'kg', package_size: 500, package_unit: 'g' } }), 3);
});

test('validade depois de aberto', () => {
  const today = new Date().toISOString().slice(0, 10);
  const p = { qty: 1, expiry: addDays(today, 100), opened_at: addDays(today, -2), open_days: 3 };
  assert.equal(effectiveExpiry(p), addDays(today, 1));
  assert.equal(expiryStatus(p, 5).level, 'soon');
});

test('voz', () => {
  assert.deepEqual(parseVoice('Gastei dois pacotes de arroz e um leite'), [
    { type: 'consume', qty: 2, text: 'arroz' }, { type: 'consume', qty: 1, text: 'leite' }]);
  assert.deepEqual(parseVoice('comprei 3 iogurtes'), [{ type: 'add', qty: 3, text: 'iogurtes' }]);
  assert.equal(parseVoice('falta lixívia')[0].type, 'shop');
});

test('datas lidas por OCR', () => {
  assert.equal(findDate('CONSUMIR DE PREFERENCIA ANTES DE: 12/08/2027 L23', '2026-11-20'), '2027-08-12');
  assert.equal(findDate('Val. 05.03.27', '2026-11-20'), '2027-03-05');
  assert.equal(findDate('EXP 14 FEV 2027', '2026-11-20'), '2027-02-14');
  assert.equal(findDate('Consumir até fim de: 08/2027', '2026-11-20'), '2027-08-31');
  assert.equal(findDate('sem data aqui', '2026-11-20'), null);
});

test('códigos GS1 com validade', () => {
  assert.deepEqual(parseGS1('(01)05601312000017(17)270812(10)L123'), { gtin: '5601312000017', expiry: '2027-08-12' });
  assert.deepEqual(parseGS1('0105601312000017172708001'), { gtin: '5601312000017', expiry: '2027-08-31' });
  assert.equal(parseGS1('5601312000017'), null);
});

test('talão', () => {
  const lines = parseReceipt(`CONTINENTE\nLEITE MIMOSA M/G 1L      0,95\n2 x IOG NAT DANONE      1,58\nSUBTOTAL 2,53\nTOTAL   2,53\nMULTIBANCO 2,53`);
  assert.deepEqual(lines, [{ name: 'LEITE MIMOSA M/G 1L', qty: 1, price: 0.95, kg: null }, { name: 'IOG NAT DANONE', qty: 2, price: 1.58, kg: null }]);
  const m = bestMatch('LEITE MIMOSA M/G 1L', [{ name: 'Leite meio-gordo', brand: 'Mimosa' }, { name: 'Leite de coco' }], 0.4);
  assert.equal(m.product.name, 'Leite meio-gordo');
});

test('estado da receita e sugestão de mín./máx.', () => {
  const products = [P({ name: 'Ovos', qty: 2 })];
  const st = recipeStatus({ servings: 2, ingredients: [{ product_id: 'Ovos', qty: 4, unit: 'un' }] }, products);
  assert.equal(st.missing, 1);
  const now = Date.now();
  const events = [...Array(12)].map((_, i) => ({ product_id: 'Leite', type: 'consume', delta: -1, at: new Date(now - i * 2.5 * 86400e3).toISOString() }));
  const s = suggestMinMax(events, 'Leite', now);
  assert.ok(s.perWeek > 2 && s.perWeek < 4);
  assert.ok(s.max > s.min);
});

test('talão com pesos e quantidades em linhas separadas', () => {
  const lines = parseReceipt(`BANANA 0,856 kg x 1,29 1,10
MACA GALA                 1,52
   0,894 kg x 1,70 EUR/kg
AGUA LUSO 1,5L            1,78
   2 X 0,89
POLPA TOMATE GULOSO       0,79
DESCONTO IMEDIATO        -0,20
TOTAL                     5,19`);
  assert.deepEqual(lines, [
    { name: 'BANANA', qty: 1, price: 1.1, kg: 0.856 },
    { name: 'MACA GALA', qty: 1, price: 1.52, kg: 0.894 },
    { name: 'AGUA LUSO 1,5L', qty: 2, price: 1.78, kg: null },
    { name: 'POLPA TOMATE GULOSO', qty: 1, price: 0.79, kg: null },
  ]);
});

test('fruta e legumes: reconhecer no talão e converter peso em unidades', async () => {
  const { matchProduce, unitsFromKg, productFromCatalog } = await import('../js/produce.js');
  assert.equal(matchProduce('MACA GALA').name, 'Maçã');
  assert.equal(matchProduce('BANAN CAT I').name, 'Banana');
  assert.equal(matchProduce('BATATA DOCE KG').name, 'Batata-doce');
  assert.equal(matchProduce('POLPA TOMATE GULOSO'), null);
  assert.equal(matchProduce('MACARRAO'), null);
  assert.equal(matchProduce('SUMO LARANJA 1L'), null);
  const banana = productFromCatalog(matchProduce('banana'));
  assert.equal(unitsFromKg(0.856, banana), 5);
  assert.equal(unitsFromKg(2.3, { unit: 'kg' }), 2.3);
});

test('frescos avisam só no fim', () => {
  const today = new Date().toISOString().slice(0, 10);
  assert.equal(expiryStatus({ qty: 3, shelf_days: 5, expiry: addDays(today, 5) }, 5).level, 'ok');
  assert.equal(expiryStatus({ qty: 3, shelf_days: 5, expiry: addDays(today, 2) }, 5).level, 'soon');
});

import { suggestWeek, listToText } from '../js/domain.js';

test('suggestWeek: preenche só refeições vazias, prefere o que expira e não repete', () => {
  const today = '2026-12-14';
  const products = [
    { id: 'p1', name: 'Natas', qty: 1, unit: 'un', expiry: '2026-12-15' },
    { id: 'p2', name: 'Massa', qty: 5, unit: 'un' },
  ];
  const recipes = [
    { id: 'a', name: 'Arroz', servings: 4, ingredients: [{ name: 'Arroz', qty: 1, unit: 'un' }] },
    { id: 'b', name: 'Bacalhau com natas', servings: 4, ingredients: [{ product_id: 'p1', name: 'Natas', qty: 1, unit: 'un' }] },
    { id: 'c', name: 'Massa', servings: 4, ingredients: [{ product_id: 'p2', name: 'Massa', qty: 1, unit: 'un' }] },
  ];
  const plan = [{ day: today, meal: 'almoco', recipe_id: 'a' }];
  const out = suggestWeek({ recipes, products, plan, from: today, days: 2, today });
  assert.equal(out.length, 3); // 4 refeições − 1 já planeada
  assert.ok(!out.some((e) => e.day === today && e.meal === 'almoco'));
  assert.equal(out[0].recipe_id, 'b'); // usa as natas a expirar
  assert.equal(out[1].recipe_id, 'c'); // depois uma que ainda não foi usada
});

test('suggestWeek: não sugere dias passados', () => {
  const out = suggestWeek({ recipes: [{ id: 'a', name: 'A', ingredients: [] }], products: [], plan: [], from: '2026-12-14', days: 3, today: '2026-12-16' });
  assert.deepEqual([...new Set(out.map((e) => e.day))], ['2026-12-16']);
});

test('listToText agrupa por corredor', () => {
  const txt = listToText([
    { name: 'Leite', qty: 6, unit: 'L', product: { category: 'Laticínios' } },
    { name: 'Pilhas', qty: 1, unit: '' },
  ], { title: 'Casa' });
  assert.match(txt, /🛒 Casa/);
  assert.ok(txt.indexOf('*Laticínios*') < txt.indexOf('*Outros*'));
  assert.match(txt, /☐ Leite — 6 L/);
});

import { parseIngredientLine, parseRecipeText, priceTrends, frequentBuys } from '../js/domain.js';

test('parseIngredientLine: quantidades, unidades e q.b.', () => {
  assert.deepEqual(parseIngredientLine('200 g de arroz'), { qty: 200, unit: 'g', name: 'Arroz' });
  assert.deepEqual(parseIngredientLine('1 colher de sopa de azeite'), { qty: 1, unit: 'colher sopa', name: 'Azeite' });
  assert.deepEqual(parseIngredientLine('sal q.b.'), { qty: 0, unit: '', name: 'Sal' });
  assert.deepEqual(parseIngredientLine('½ chávena de leite'), { qty: 0.5, unit: 'chávena', name: 'Leite' });
  assert.deepEqual(parseIngredientLine('1 1/2 chávenas de farinha'), { qty: 1.5, unit: 'chávena', name: 'Farinha' });
  assert.deepEqual(parseIngredientLine('1 lata de grão (400g)'), { qty: 1, unit: 'lata', name: 'Grão' });
  assert.deepEqual(parseIngredientLine('meia cebola'), { qty: 0.5, unit: '', name: 'Cebola' });
});

test('parseRecipeText: com e sem cabeçalhos', () => {
  const r = parseRecipeText('Bacalhau à Brás\nPara 4 pessoas\n\nIngredientes:\n400 g de bacalhau\n6 ovos\nAzeite q.b.\n\nPreparação:\n1. Aloure a cebola.\n2. Junte o bacalhau.');
  assert.equal(r.name, 'Bacalhau à Brás');
  assert.equal(r.servings, 4);
  assert.deepEqual(r.ingredients.map((i) => i.name), ['Bacalhau', 'Ovos', 'Azeite']);
  assert.equal(r.instructions, 'Aloure a cebola.\nJunte o bacalhau.');
  const s = parseRecipeText('Sopa\n2 batatas\n1 l de água\nCoza tudo durante 20 minutos e triture bem com a varinha mágica até ficar cremoso.');
  assert.equal(s.ingredients.length, 2);
  assert.match(s.instructions, /^Coza/);
});

test('priceTrends e frequentBuys', () => {
  const t = priceTrends([
    { product_id: 'a', store: 'continente', kind: 'same', price: 1.2, fetched_at: '2026-12-01' },
    { product_id: 'a', store: 'continente', kind: 'same', price: 0.99, fetched_at: '2026-12-10' },
    { product_id: 'a', store: 'auchan', kind: 'same', price: 1, fetched_at: '2026-12-10' },
  ], 'a');
  assert.deepEqual(t.get('continente').diff, -0.21);
  assert.ok(!t.has('auchan'));
  const now = Date.parse('2026-12-14T12:00:00Z');
  const ev = (n, at) => ({ type: 'buy', product_id: n, product_name: n, at });
  const f = frequentBuys([ev('Pão', '2026-12-01'), ev('Pão', '2026-12-08'), ev('Sal', '2026-12-01'), ev('Leite', '2026-12-02'), ev('Leite', '2026-12-09')], (c) => c.name === 'Leite', { now });
  assert.deepEqual(f.map((x) => x.name), ['Pão']);
});

test('convertToProduct: unidades para kg com peso médio', () => {
  assert.equal(convertToProduct(2, 'un', { unit: 'kg', unit_kg: 0.15 }), 0.3);
  assert.equal(convertToProduct(2, 'un', { unit: 'kg' }), 2); // sem peso médio, fica como está
});

import { linkIngredient } from '../js/domain.js';
test('linkIngredient liga descrições ao produto base', () => {
  const ps = [{ id: 1, name: 'Cebola' }, { id: 2, name: 'Azeite' }, { id: 3, name: 'Batata' }, { id: 4, name: 'Bacalhau' }, { id: 5, name: 'Bacalhau desfiado' }, { id: 6, name: 'Limões' }];
  assert.equal(linkIngredient('Cebola grande', ps)?.id, 1);
  assert.equal(linkIngredient('Azeite virgem extra Pingo Doce', ps)?.id, 2);
  assert.equal(linkIngredient('Batatas', ps)?.id, 3);
  assert.equal(linkIngredient('Lombos de bacalhau demolhado', ps)?.id, 4);
  assert.equal(linkIngredient('Bacalhau desfiado', ps)?.id, 5);
  assert.equal(linkIngredient('Sumo de limão', ps)?.id, 6);
  assert.equal(linkIngredient('Pickles', ps), null);
});

import { priceDrops, weeklySummary } from '../js/domain.js';
test('priceDrops: só descidas de 5 % ou mais em relação ao último preço da mesma loja', () => {
  const old = [
    { product_id: 'a', store: 'continente', kind: 'same', price: 2.0, fetched_at: '2026-12-01' },
    { product_id: 'a', store: 'continente', kind: 'same', price: 1.5, fetched_at: '2026-11-01' },
    { product_id: 'b', store: 'auchan', kind: 'same', price: 1.0, fetched_at: '2026-12-01' },
  ];
  const drops = priceDrops(old, [
    { product_id: 'a', store: 'continente', kind: 'same', price: 1.6, item_name: 'Azeite' },
    { product_id: 'b', store: 'auchan', kind: 'same', price: 0.98 },
    { product_id: 'c', store: 'auchan', kind: 'same', price: 0.5 },
    { product_id: 'a', store: 'continente', kind: 'cheapest', price: 0.5 },
  ]);
  assert.deepEqual(drops, [{ product_id: 'a', name: 'Azeite', store: 'continente', price: 1.6, before: 2 }]);
});

test('weeklySummary', () => {
  const now = new Date('2026-12-14T10:00:00Z');
  const ev = (type, at, extra = {}) => ({ type, at, user_name: 'Rita', ...extra });
  const s = weeklySummary({
    now,
    products: [{ id: 'l', name: 'Leite', qty: 0, min: 2, max: 6, unit: 'L' }],
    prices: [{ product_id: 'l', store: 'continente', kind: 'same', price: 0.8, fetched_at: '2026-12-01' }],
    events: [
      ev('buy', '2026-12-10T10:00:00Z', { price: 30 }), ev('buy', '2026-12-02T10:00:00Z', { price: 50 }),
      ev('waste', '2026-12-12T10:00:00Z', { product_id: 'l', product_name: 'Leite', delta: -2 }),
      ev('consume', '2026-12-11T10:00:00Z', { product_name: 'Pão' }), ev('consume', '2026-12-12T10:00:00Z', { product_name: 'Pão' }),
    ],
  });
  assert.equal(s.spent, 30);
  assert.equal(s.spentBefore, 50);
  assert.deepEqual(s.wasted, ['Leite']);
  assert.equal(s.wastedValue, 1.6);
  assert.deepEqual(s.topUsed, ['Pão', 'Leite'].slice(0, 1));
  assert.equal(s.low, 1);
  assert.deepEqual(s.people, ['Rita']);
});
