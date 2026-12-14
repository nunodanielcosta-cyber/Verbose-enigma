import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractRecipe, safeUrl, decode } from '../supabase/functions/receita/lib.js';

const page = (ld) => `<html><head><script type="application/ld+json">${JSON.stringify(ld)}</script></head><body></body></html>`;

test('extractRecipe: Recipe dentro de @graph, com secções e entidades', () => {
  const html = page({ '@context': 'https://schema.org', '@graph': [
    { '@type': 'WebPage', name: 'x' },
    { '@type': ['Recipe'], name: 'Arroz de pato &amp; chouri&ccedil;o', recipeYield: ['4', '4 pessoas'], image: { url: 'https://x.pt/a.jpg' },
      recipeIngredient: ['1 pato', '300 g de arroz', '<b>1</b> chouriço'],
      recipeInstructions: [{ '@type': 'HowToSection', name: 'Pato', itemListElement: [{ '@type': 'HowToStep', text: 'Coza o pato.' }] }, { '@type': 'HowToStep', text: 'Junte o arroz.' }] },
  ] });
  const r = extractRecipe(html, 'https://x.pt/r');
  assert.equal(r.servings, 4);
  assert.equal(r.image, 'https://x.pt/a.jpg');
  assert.deepEqual(r.ingredients, ['1 pato', '300 g de arroz', '1 chouriço']);
  assert.deepEqual(r.instructions, ['Pato:', 'Coza o pato.', 'Junte o arroz.']);
  assert.match(r.name, /^Arroz de pato & chouri/);
});

test('extractRecipe: instruções em texto e página sem receita', () => {
  const r = extractRecipe(page({ '@type': 'Recipe', name: 'Sopa', recipeIngredient: ['2 batatas'], recipeInstructions: '<p>Coza.</p><p>Triture.</p>' }));
  assert.deepEqual(r.instructions, ['Coza.', 'Triture.']);
  assert.equal(extractRecipe('<html><script type="application/ld+json">{"@type":"Article"}</script></html>'), null);
  assert.equal(extractRecipe('<html>sem dados</html>'), null);
});

test('safeUrl recusa endereços internos', () => {
  for (const u of ['http://localhost/', 'http://127.0.0.1/', 'http://[::1]/', 'file:///etc/passwd', 'http://intranet/', 'https://a.b.local/', 'http://x.pt:8080/', 'https://user:pw@x.pt/']) assert.equal(safeUrl(u), null, u);
  assert.equal(safeUrl('https://www.pingodoce.pt/receitas/a/'), 'https://www.pingodoce.pt/receitas/a/');
  assert.equal(decode('a&nbsp;<i>b</i>&#233;'), 'a b é');
});
