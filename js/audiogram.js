// OtoDita — audiograma tonal/vocal e impedancimetria: cálculo e texto para o registo
// Grau de hipoacusia segundo a classificação BIAP (média de 500, 1000, 2000 e 4000 Hz).

export const FREQS = [250, 500, 1000, 2000, 3000, 4000, 6000, 8000];
export const BONE_FREQS = [500, 1000, 2000, 3000, 4000];
export const PTA_FREQS = [500, 1000, 2000, 4000];
export const EARS = [
  { id: 'od', label: 'OD', name: 'ouvido direito', color: '#C8323C' },
  { id: 'oe', label: 'OE', name: 'ouvido esquerdo', color: '#1F5FBF' },
];
export const TYMP_TYPES = ['A', 'As', 'Ad', 'B', 'C'];

const num = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));

/** Média tonal (PTA) nas frequências indicadas; null se faltar alguma. */
export function pta(thresholds, freqs = PTA_FREQS) {
  const vals = freqs.map((f) => num(thresholds?.[f]));
  if (vals.some((v) => v == null)) return null;
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
}

/** Grau BIAP a partir da média tonal da via aérea. */
export function biapGrade(p) {
  if (p == null) return null;
  if (p <= 20) return 'audição normal';
  if (p <= 40) return 'ligeira';
  if (p <= 55) return 'moderada (1.º grau)';
  if (p <= 70) return 'moderada (2.º grau)';
  if (p <= 80) return 'severa (1.º grau)';
  if (p <= 90) return 'severa (2.º grau)';
  if (p < 120) return 'profunda';
  return 'cofose';
}

/** Analisa um ouvido: { air: {freq: dB}, bone: {freq: dB} } */
export function analyzeEar(ear) {
  const air = ear?.air || {};
  const bone = ear?.bone || {};
  const ptaAir = pta(air);
  // via óssea: média das frequências PTA disponíveis (mín. 3)
  const bfreqs = PTA_FREQS.filter((f) => num(bone[f]) != null);
  const ptaBone = bfreqs.length >= 3 ? pta(bone, bfreqs) : null;
  const res = { ptaAir, ptaBone, grade: biapGrade(ptaAir), type: null, gap: null, shape: null };
  if (ptaAir == null) return res;
  if (ptaAir <= 20) {
    res.type = 'normal';
  } else if (ptaBone == null) {
    res.type = 'indeterminado';
  } else {
    const airAtB = pta(air, bfreqs);
    res.gap = airAtB - ptaBone;
    if (res.gap >= 15) res.type = ptaBone <= 20 ? 'transmissão' : 'mista';
    else res.type = 'neurossensorial';
  }
  // configuração: descendente nos agudos
  const low = [500, 1000].map((f) => num(air[f]));
  const high = [4000, 8000].map((f) => num(air[f])).filter((v) => v != null);
  if (low.every((v) => v != null) && high.length) {
    const dl = (low[0] + low[1]) / 2;
    const dh = high.reduce((a, b) => a + b, 0) / high.length;
    if (dh - dl >= 20) res.shape = 'descendente nos agudos';
    else if (dl - dh >= 20) res.shape = 'ascendente (graves mais afetados)';
  }
  // entalhe nos 4 kHz (trauma acústico)
  const n3 = num(air[3000]); const n4 = num(air[4000]); const n2 = num(air[2000]); const n8 = num(air[8000]) ?? num(air[6000]);
  if (n4 != null && n2 != null && n8 != null && n4 - n2 >= 15 && n4 - n8 >= 10 && (n3 == null || n4 >= n3)) res.notch = true;
  return res;
}

/** Assimetria interaural: ≥15 dB em 2 frequências contíguas (via aérea). */
export function asymmetry(od, oe) {
  let run = 0;
  for (const f of FREQS) {
    const a = num(od?.air?.[f]); const b = num(oe?.air?.[f]);
    if (a != null && b != null && Math.abs(a - b) >= 15) { run++; if (run >= 2) return true; } else run = 0;
  }
  return false;
}

function earSentence(label, r) {
  if (r.ptaAir == null) return null;
  if (r.type === 'normal') return `${label} — audição dentro da normalidade (média tonal ${r.ptaAir} dB).`;
  const tipo = {
    indeterminado: 'hipoacusia (tipo não determinado — sem via óssea)',
    neurossensorial: 'hipoacusia neurossensorial',
    'transmissão': 'hipoacusia de transmissão',
    mista: 'hipoacusia mista',
  }[r.type];
  const extras = [];
  extras.push(`média tonal VA ${r.ptaAir} dB`);
  if (r.ptaBone != null) extras.push(`VO ${r.ptaBone} dB`);
  if (r.gap != null && r.gap >= 15) extras.push(`gap aéreo-ósseo ${r.gap} dB`);
  let s = `${label} — ${tipo} ${r.grade}`;
  if (r.shape) s += `, ${r.shape}`;
  if (r.notch) s += ', com entalhe nos 4 kHz';
  return `${s} (${extras.join('; ')}).`;
}

/**
 * Gera o texto para «Exames complementares».
 * data = { od: {air, bone, srt, disc, tymp, reflex}, oe: {...} }
 */
export function audiogramText(data) {
  const parts = [];
  const r = { od: analyzeEar(data.od), oe: analyzeEar(data.oe) };
  const tonal = EARS.map((e) => earSentence(e.label, r[e.id])).filter(Boolean);
  if (tonal.length) {
    let t = 'Audiograma tonal: ' + tonal.join(' ');
    if (asymmetry(data.od, data.oe)) t += ' Assimetria interaural (≥ 15 dB em 2 frequências contíguas).';
    parts.push(t);
  }
  const vocal = EARS.map((e) => {
    const d = data[e.id] || {};
    const srt = num(d.srt); const disc = num(d.disc);
    const bits = [];
    if (srt != null) bits.push(`SRT ${srt} dB`);
    if (disc != null) bits.push(`discriminação máxima ${disc}%`);
    return bits.length ? `${e.label} ${bits.join(', ')}` : null;
  }).filter(Boolean);
  if (vocal.length) parts.push(`Audiometria vocal: ${vocal.join('; ')}.`);

  const tymp = EARS.map((e) => (data[e.id]?.tymp ? `${e.label} tipo ${data[e.id].tymp}` : null)).filter(Boolean);
  if (tymp.length) parts.push(`Timpanograma: ${tymp.join(', ')}.`);
  const refl = EARS.map((e) => {
    const v = data[e.id]?.reflex;
    return v ? `${v} ${e.id === 'od' ? 'à direita' : 'à esquerda'}` : null;
  }).filter(Boolean);
  if (refl.length) parts.push(`Reflexos estapédicos ${refl.join(', ')}.`);
  return parts.join('\n');
}

/** Desenha o audiograma em SVG (O vermelho = OD, X azul = OE; < > via óssea). */
export function audiogramSvg(data, { width = 520, height = 340 } = {}) {
  const pad = { l: 44, r: 14, t: 26, b: 22 };
  const W = width - pad.l - pad.r; const H = height - pad.t - pad.b;
  const x = (i) => pad.l + (i / (FREQS.length - 1)) * W;
  const y = (db) => pad.t + ((db + 10) / 130) * H; // -10 .. 120
  let g = '';
  for (let db = -10; db <= 120; db += 10) {
    g += `<line x1="${pad.l}" x2="${pad.l + W}" y1="${y(db)}" y2="${y(db)}" class="ag-grid"${db === 20 ? ' stroke-dasharray="4 3"' : ''}/>`;
    g += `<text x="${pad.l - 6}" y="${y(db) + 4}" class="ag-lbl" text-anchor="end">${db}</text>`;
  }
  FREQS.forEach((f, i) => {
    g += `<line x1="${x(i)}" x2="${x(i)}" y1="${pad.t}" y2="${pad.t + H}" class="ag-grid"/>`;
    g += `<text x="${x(i)}" y="${pad.t - 8}" class="ag-lbl" text-anchor="middle">${f >= 1000 ? f / 1000 + 'k' : f}</text>`;
  });
  for (const e of EARS) {
    const air = data[e.id]?.air || {};
    const pts = FREQS.map((f, i) => (num(air[f]) != null ? [x(i), y(num(air[f]))] : null));
    let path = ''; let pen = false;
    for (const p of pts) { if (p) { path += (pen ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); pen = true; } else pen = false; }
    if (path) g += `<path d="${path}" fill="none" stroke="${e.color}" stroke-width="2"/>`;
    for (const p of pts) {
      if (!p) continue;
      g += e.id === 'od'
        ? `<circle cx="${p[0]}" cy="${p[1]}" r="6" fill="none" stroke="${e.color}" stroke-width="2"/>`
        : `<path d="M${p[0] - 5} ${p[1] - 5}L${p[0] + 5} ${p[1] + 5}M${p[0] + 5} ${p[1] - 5}L${p[0] - 5} ${p[1] + 5}" stroke="${e.color}" stroke-width="2"/>`;
    }
    const bone = data[e.id]?.bone || {};
    FREQS.forEach((f, i) => {
      const v = num(bone[f]);
      if (v == null) return;
      const cx = x(i) + (e.id === 'od' ? -10 : 10); const cy = y(v);
      const d = e.id === 'od' ? `M${cx + 4} ${cy - 6}L${cx - 4} ${cy}L${cx + 4} ${cy + 6}` : `M${cx - 4} ${cy - 6}L${cx + 4} ${cy}L${cx - 4} ${cy + 6}`;
      g += `<path d="${d}" fill="none" stroke="${e.color}" stroke-width="2"/>`;
    });
  }
  return `<svg viewBox="0 0 ${width} ${height}" class="audiogram" role="img" aria-label="Audiograma">${g}</svg>`;
}
