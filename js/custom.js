// OtoDita — personalização: textos de exame normal, frases rápidas, modelos de consulta e correções
import { SECTIONS, SECTION_BY_ID, normalize } from './orl.js';

/* ----------------------------- frases rápidas ----------------------------- */
// Formato (uma por linha):  secção | nome | texto
export const DEFAULT_PHRASES = `plano | Lavagens nasais | Lavagens nasais com soro fisiológico isotónico, 3 x/dia.
plano | Corticoide nasal | Mometasona spray nasal, 2 nebulizações em cada narina 1 x/dia, durante 3 meses.
plano | Higiene vocal | Medidas de higiene vocal explicadas; terapia da fala.
plano | Medidas anti-refluxo | Medidas gerais anti-refluxo explicadas.
plano | Manobra de Epley | Realizada manobra de Epley; ensino de medidas posturais.
plano | Reabilitação vestibular | Referenciado(a) para reabilitação vestibular.
plano | Pedido audiograma | Pedido audiograma tonal e vocal com impedancimetria.
plano | Proteção auditiva | Evitar entrada de água nos ouvidos.
seguimento | Reavaliação 3 meses | Reavaliação em consulta de ORL dentro de 3 meses.
seguimento | Alta | Alta da consulta de ORL. Regressar em SOS.
seguimento | Sinais de alarme | Explicados sinais de alarme e indicação para recorrer ao Serviço de Urgência se necessário.`;

export function parsePhrases(text) {
  return (text || '').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => {
    const [sec, name, ...rest] = l.split('|').map((x) => x.trim());
    const id = resolveSection(sec);
    return id && name && rest.length ? { section: id, name, text: rest.join(' | ') } : null;
  }).filter(Boolean);
}

/* ---------------------------- modelos de consulta --------------------------- */
// Formato:  # Nome do modelo
//           secção: o que documentar (aparece como guia no campo)
//           secção = texto pré-preenchido
export const DEFAULT_TEMPLATES = `# Consulta geral ORL

# Hipoacusia / Otologia
motivo: hipoacusia, acufeno, otalgia, otorreia?
hda: lado, início (súbito/progressivo), duração, flutuação, acufeno, plenitude, vertigem, otorreia, otalgia, exposição a ruído, ototóxicos, antecedentes familiares, uso de prótese
otoscopia: CAE, MT (integridade, retração, efusão) — OD / OE
vestibular: Weber, Rinne
complementares: audiograma tonal e vocal, timpanograma, reflexos estapédicos

# Vertigem / VPPB
hda: tipo de tontura (rotatória/instabilidade), duração das crises, desencadeantes (posição, movimentos cefálicos), sintomas auditivos, cefaleia, sintomas neurológicos, nº de episódios
vestibular: nistagmo espontâneo/evocado, HIT, Dix-Hallpike D/E, roll test, Romberg, Unterberger, provas cerebelosas, skew
escalas: DHI
plano: manobra de reposicionamento, reabilitação vestibular, medidas posturais

# Rinologia / Rinossinusite
hda: obstrução nasal (lado), rinorreia (anterior/posterior, aspeto), dor/pressão facial, hiposmia, epistaxe, duração (> 12 semanas?), tratamentos já feitos, alergias
rinoscopia: septo, cornetos, mucosa, meatos médios (pólipos, secreções), rinofaringe
escalas: SNOT-22
complementares: TC dos seios perinasais, testes cutâneos

# SAOS / Roncopatia
hda: roncopatia, apneias presenciadas, sonolência diurna, sono não reparador, cefaleias matinais, nictúria, IMC, consumo de álcool/sedativos
orofaringe: amígdalas (grau), Mallampati / Friedman, palato, úvula, base da língua
rinoscopia: permeabilidade nasal, septo, cornetos
escalas: Epworth
complementares: polissonografia / poligrafia (IAH, SpO2 mínima)

# Voz / Laringe
hda: disfonia (início, evolução, flutuação), uso vocal profissional, tabagismo, refluxo, disfagia, odinofagia, dispneia, perda de peso
laringe: pregas vocais (lesões, mobilidade), encerramento glótico, supraglote, hipofaringe
escalas: VHI-10
plano: higiene vocal, terapia da fala

# Pós-operatório amigdalectomia
motivo = Consulta de pós-operatório de amigdalectomia.
hda: dias de pós-operatório, dor, alimentação, hemorragia, febre
orofaringe: lojas amigdalinas (fibrina, sinais de hemorragia), úvula

# Pós-operatório septoplastia / cirurgia nasal
motivo = Consulta de pós-operatório de cirurgia nasal.
hda: dias de pós-operatório, obstrução nasal, epistaxe, dor, lavagens
rinoscopia: septo, sinéquias, crostas, splints`;

export function parseTemplates(text) {
  const out = [];
  let cur = null;
  for (const raw of (text || '').split('\n')) {
    const l = raw.trim();
    if (!l) continue;
    if (l.startsWith('#')) {
      cur = { name: l.replace(/^#+\s*/, ''), hints: {}, prefill: {} };
      out.push(cur);
      continue;
    }
    if (!cur) continue;
    const m = l.match(/^([^:=]+?)\s*([:=])\s*(.*)$/);
    if (!m) continue;
    const id = resolveSection(m[1]);
    if (!id) continue;
    (m[2] === '=' ? cur.prefill : cur.hints)[id] = m[3];
  }
  return out;
}

/* ------------------------------- correções -------------------------------- */
// Formato:  o que é reconhecido => texto correto
export const DEFAULT_CORRECTIONS = `# Exemplos (apague o # para ativar):
# mometasona furoato => furoato de mometasona
# ouvido direito => OD`;

const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function parseCorrections(text) {
  return (text || '').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && l.includes('=>')).map((l) => {
    const [from, to] = l.split('=>').map((x) => x.trim());
    if (!from) return null;
    return [new RegExp('(?<![\\p{L}\\d])' + escRe(from).replace(/\s+/g, '\\s+') + '(?![\\p{L}\\d])', 'giu'), to];
  }).filter(Boolean);
}

export function applyCustomCorrections(text, rules) {
  let t = text;
  for (const [re, rep] of rules) t = t.replace(re, rep);
  return t;
}

/* ------------------------------ exame normal ------------------------------ */
export function defaultMacros() {
  return Object.fromEntries(SECTIONS.filter((s) => s.macro).map((s) => [s.id, s.macro]));
}

/** Aceita id, rótulo curto ou rótulo completo da secção. */
export function resolveSection(name) {
  const n = normalize(name || '').trim();
  if (!n) return null;
  if (SECTION_BY_ID[n]) return n;
  const s = SECTIONS.find((x) => normalize(x.short) === n || normalize(x.label) === n || x.triggers.some((t) => normalize(t.replace(/^\+/, '')) === n));
  return s ? s.id : null;
}

/* --------------------------- exportar / importar --------------------------- */
const EXPORT_EXCLUDE = new Set(['llmApiKey', 'version']);

export function exportConfig(settings) {
  const cfg = Object.fromEntries(Object.entries(settings).filter(([k]) => !EXPORT_EXCLUDE.has(k)));
  return JSON.stringify({ app: 'OtoDita', type: 'definicoes', exported: new Date().toISOString(), settings: cfg }, null, 2);
}

export function importConfig(json, current) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  if (data?.app !== 'OtoDita' || !data.settings) throw new Error('O ficheiro não contém definições do OtoDita.');
  const next = { ...current };
  for (const [k, v] of Object.entries(data.settings)) {
    if (k in current && !EXPORT_EXCLUDE.has(k) && typeof v === typeof current[k]) next[k] = v;
    else if (k === 'macros' && typeof v === 'object') next.macros = v;
  }
  return next;
}
