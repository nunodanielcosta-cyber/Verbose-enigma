import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeEar, audiogramText, biapGrade, asymmetry } from '../js/audiogram.js';
import { scoreScale, scaleText } from '../js/scales.js';
import { checkNote } from '../js/checks.js';
import { suggestCodes, applyCode } from '../js/icd.js';
import { parsePhrases, parseTemplates, DEFAULT_PHRASES, DEFAULT_TEMPLATES, parseCorrections, applyCustomCorrections, exportConfig, importConfig } from '../js/custom.js';
import { organize, emptyNote } from '../js/organizer.js';
import { docFallback } from '../js/documents.js';

const ear = (air, bone) => ({ air: Object.fromEntries(Object.entries(air).map(([k, v]) => [k, v])), bone: bone || {} });

test('audiograma: graus BIAP e tipo', () => {
  assert.equal(biapGrade(15), 'audição normal');
  assert.equal(biapGrade(35), 'ligeira');
  assert.equal(biapGrade(60), 'moderada (2.º grau)');
  assert.equal(biapGrade(95), 'profunda');
  const sn = analyzeEar(ear({ 250: 20, 500: 25, 1000: 30, 2000: 40, 4000: 60, 8000: 70 }, { 500: 25, 1000: 30, 2000: 35, 4000: 55 }));
  assert.equal(sn.ptaAir, 39); assert.equal(sn.type, 'neurossensorial'); assert.equal(sn.shape, 'descendente nos agudos');
  const tr = analyzeEar(ear({ 500: 40, 1000: 40, 2000: 35, 4000: 35 }, { 500: 10, 1000: 10, 2000: 15, 4000: 10 }));
  assert.equal(tr.type, 'transmissão');
  const mx = analyzeEar(ear({ 500: 60, 1000: 60, 2000: 65, 4000: 70 }, { 500: 35, 1000: 35, 2000: 40, 4000: 45 }));
  assert.equal(mx.type, 'mista');
});

test('audiograma: texto completo', () => {
  const od = { air: { 500: 10, 1000: 10, 2000: 15, 4000: 15, 8000: 15 }, tymp: 'A', reflex: 'presentes' };
  const oe = { air: { 500: 40, 1000: 45, 2000: 50, 4000: 60, 8000: 70 }, bone: { 500: 40, 1000: 45, 2000: 45, 4000: 55 }, srt: 45, disc: 80, tymp: 'A', reflex: 'ausentes' };
  assert.ok(asymmetry(od, oe));
  const t = audiogramText({ od, oe });
  assert.match(t, /OD — audição dentro da normalidade \(média tonal 13 dB\)/);
  assert.match(t, /OE — hipoacusia neurossensorial moderada \(1\.º grau\)/);
  assert.match(t, /Assimetria interaural/);
  assert.match(t, /Audiometria vocal: OE SRT 45 dB, discriminação máxima 80%/);
  assert.match(t, /Timpanograma: OD tipo A, OE tipo A\./);
  assert.match(t, /Reflexos estapédicos presentes à direita, ausentes à esquerda\./);
});

test('escalas: pontuação', () => {
  const r = scoreScale('epworth', [3, 2, 2, 1, 3, 0, 2, 1]);
  assert.equal(r.total, 14); assert.equal(r.interpretation, 'sonolência diurna ligeira'); assert.ok(r.complete);
  const dhi = scoreScale('dhi', Array(25).fill(4));
  assert.equal(dhi.total, 100); assert.deepEqual(dhi.sub, { P: 28, E: 36, F: 36 });
  assert.equal(scaleText('vhi10', [2, 2, 2, 2, 2, 2]), 'VHI-10: 12/40 — alterado (> 11) [6/10 itens respondidos].');
});

test('verificações: lateralidade e medicação', () => {
  const n = { ...emptyNote(), hda: 'Otalgia esquerda há 3 dias.', otoscopia: 'MT esquerda abaulada.', diagnostico: 'Otite média aguda direita.', plano: 'Amoxicilina 1 g de 12/12 h; ibuprofeno.' };
  const w = checkNote(n);
  assert.ok(w.some((x) => x.level === 'alto' && /DIREITO/.test(x.msg)));
  assert.ok(w.some((x) => /ibuprofeno.*falta dose, posologia, duração/.test(x.msg)));
  assert.ok(w.some((x) => /Amoxicilina.*falta duração/.test(x.msg)));
  const ok = { ...emptyNote(), hda: 'Otalgia direita.', diagnostico: 'Otite média aguda direita.', plano: 'Amoxicilina 1 g de 12/12 h durante 8 dias.' };
  assert.deepEqual(checkNote(ok), []);
});

test('CID-10: sugestões com lateralidade', () => {
  const s = suggestCodes('Otite média aguda direita; VPPB do canal posterior esquerdo; Desvio septal');
  assert.deepEqual(s.map((x) => x.code), ['H66.001', 'H81.12', 'J34.2']);
  assert.equal(suggestCodes('Hipoacusia neurossensorial bilateral')[0].code, 'H90.3');
  const t = applyCode('Otite média aguda direita; Desvio septal', 'Otite média aguda direita', 'H66.001');
  assert.equal(t, 'Otite média aguda direita (CID-10: H66.001); Desvio septal');
  assert.equal(suggestCodes(t).length, 1);
});

test('personalização: frases, modelos, correções, macros', () => {
  const p = parsePhrases(DEFAULT_PHRASES);
  assert.ok(p.length >= 10); assert.equal(p[0].section, 'plano');
  const tpl = parseTemplates(DEFAULT_TEMPLATES);
  const v = tpl.find((x) => x.name.startsWith('Vertigem'));
  assert.match(v.hints.vestibular, /Dix-Hallpike/);
  assert.equal(tpl.find((x) => x.name.startsWith('Pós-operatório amig')).prefill.motivo, 'Consulta de pós-operatório de amigdalectomia.');
  const rules = parseCorrections('ouvido direito => OD\n# x => y');
  assert.equal(applyCustomCorrections('Dor no ouvido  direito', rules), 'Dor no OD');
  const n = organize('Otoscopia normal.', { macros: { otoscopia: 'Texto do Dr.' } });
  assert.equal(n.otoscopia, 'Texto do Dr.');
});

test('exportar/importar definições sem chave', () => {
  const cur = { format: 'soap', llmApiKey: 'segredo', macros: {} };
  const json = exportConfig(cur);
  assert.ok(!json.includes('segredo'));
  const next = importConfig(json.replace('"soap"', '"orl"'), cur);
  assert.equal(next.format, 'orl'); assert.equal(next.llmApiKey, 'segredo');
  assert.throws(() => importConfig('{}', cur));
});

test('documentos sem IA', () => {
  const n = { ...emptyNote(), motivo: 'Hipoacusia esquerda.', diagnostico: 'Hipoacusia neurossensorial esquerda.', plano: 'Pedido RM dos CAI.' };
  const mf = docFallback('mf', n);
  assert.match(mf, /^Exmo\(a\)\. Colega,/); assert.match(mf, /por hipoacusia esquerda\./); assert.match(mf, /Com os melhores cumprimentos,$/);
  assert.match(docFallback('mcdt', n), /Pedido: Pedido RM dos CAI\./);
});
