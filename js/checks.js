// OtoDita — verificações de segurança do registo antes de copiar para o SClinico
import { normalize } from './orl.js';

const DRUGS = [
  'amoxicilina', 'clavulanico', 'azitromicina', 'claritromicina', 'cefuroxima', 'cefixima', 'cefaclor', 'levofloxacina',
  'ciprofloxacina', 'ofloxacina', 'moxifloxacina', 'doxiciclina', 'clindamicina', 'metronidazol', 'fluconazol', 'clotrimazol',
  'prednisolona', 'prednisona', 'deflazacorte', 'metilprednisolona', 'dexametasona', 'betametasona',
  'mometasona', 'fluticasona', 'budesonido', 'budesonida', 'beclometasona', 'triamcinolona', 'ciclesonida',
  'azelastina', 'olopatadina', 'cetirizina', 'levocetirizina', 'desloratadina', 'loratadina', 'bilastina', 'rupatadina',
  'ebastina', 'fexofenadina', 'montelucaste', 'oximetazolina', 'xilometazolina', 'ipratropio',
  'betahistina', 'cinarizina', 'flunarizina', 'dimenidrinato', 'metoclopramida', 'sulpirida', 'ondansetrom',
  'ibuprofeno', 'paracetamol', 'metamizol', 'naproxeno', 'cetoprofeno', 'diclofenac', 'tramadol', 'nimesulida',
  'omeprazol', 'esomeprazol', 'pantoprazol', 'lansoprazol', 'rabeprazol', 'alginato',
  'aciclovir', 'valaciclovir', 'famciclovir', 'acido tranexamico',
];

// Termos que indicam doses, frequências e duração
const DOSE = /\d+(?:[.,]\d+)?\s*(?:mg|g|mcg|µg|ug|ml|ui|%|gotas?|puffs?|inala[cç][oõ]es|nebuliza[cç][oõ]es|jatos?|aplica[cç][oõ]es|cp|comp|comprimidos?|c[aá]psulas?|saquetas?|ampolas?)\b|\b(?:uma|duas|tres|três|quatro|1|2|3|4)\s+(?:gotas?|nebuliza[cç][oõ]es|jatos?|aplica[cç][oõ]es|comprimidos?|c[aá]psulas?|puffs?)/i;
const FREQ = /\d+\s*\/\s*\d+\s*h|\d+\s*(?:x|vezes)\b|\b(?:id|bid|tid|qid)\b|\bao (?:deitar|pequeno-almo[cç]o|almo[cç]o|jantar)|\b(?:de manh[ãa]|[àa] noite|[àa] tarde)|\bpor dia|\/dia|\bdi[áa]ri[oa]|\bem sos\b|\bsos\b|\bde \d+ em \d+/i;
const DURATION = /\bdurante\b|\d+\s*(?:dias?|semanas?|meses|m[eê]s)|\bem sos\b|\bsos\b|\bcr[oó]nic|\bmanter\b|\bat[eé] (?:reavalia|nova|[àa] consulta|melhoria)|\bcontínu|\bcontinu/i;

function sides(text) {
  const n = normalize(text);
  const s = { d: false, e: false, b: false };
  if (/\bbilatera|\bambos os|\bambas as|\bod\s*(?:e|\/)\s*oe\b/.test(n)) s.b = true;
  if (/\bdireit|\bod\b|\bfnd\b|\ba direita\b/.test(n)) s.d = true;
  if (/\besquerd|\boe\b|\bfne\b|\ba esquerda\b/.test(n)) s.e = true;
  return s;
}

const CONTRADICTIONS = [
  { field: 'otoscopia', a: /integr/, b: /perfura/, msg: 'Otoscopia refere membrana «íntegra» e «perfuração» — confirme o lado de cada achado.' },
  { field: 'rinoscopia', a: /septo (nasal )?centrad/, b: /desvio septal|septo desviad/, msg: 'Rinoscopia refere «septo centrado» e «desvio septal».' },
  { field: 'vestibular', a: /sem nistagmo/, b: /nistagmo (horizontal|vertical|torsional|rotatori|geotropic|ageotropic|espontaneo [a-z]+ para)/, msg: 'Exame vestibular refere «sem nistagmo» e descreve nistagmo.' },
  { field: 'pescoco', a: /sem adenopatias/, b: /adenopatia (cervical|submandibular|jugulo|palpavel|com|de \d)/, msg: 'Pescoço refere «sem adenopatias» e descreve adenopatia.' },
];

/**
 * Devolve uma lista de avisos { level: 'alto'|'medio'|'info', msg }.
 */
export function checkNote(note) {
  const w = [];
  const get = (id) => (note[id] || '').trim();

  // 1. Lateralidade: diagnóstico vs história e exame (os MCDT descrevem habitualmente os dois lados)
  const diag = get('diagnostico');
  if (diag) {
    const dS = sides(diag);
    const restText = ['motivo', 'hda', 'otoscopia', 'rinoscopia', 'vestibular', 'exame'].map(get).join(' ');
    const rS = sides(restText);
    if (!dS.b && (rS.d || rS.e) && !rS.b) {
      if (dS.d && !dS.e && rS.e && !rS.d) w.push({ level: 'alto', msg: 'Lateralidade: o diagnóstico refere o lado DIREITO, mas a história/exame só referem o lado ESQUERDO.' });
      if (dS.e && !dS.d && rS.d && !rS.e) w.push({ level: 'alto', msg: 'Lateralidade: o diagnóstico refere o lado ESQUERDO, mas a história/exame só referem o lado DIREITO.' });
    }
    // procedimentos/plano com lado oposto ao diagnóstico
    const pS = sides(get('plano'));
    if (!dS.b && !pS.b && (dS.d !== dS.e) && (pS.d !== pS.e) && dS.d !== pS.d) {
      w.push({ level: 'alto', msg: `Lateralidade: o plano refere o lado ${pS.d ? 'DIREITO' : 'ESQUERDO'} e o diagnóstico o lado ${dS.d ? 'DIREITO' : 'ESQUERDO'}.` });
    }
  }

  // 2. Medicação sem dose / frequência / duração
  const plano = get('plano');
  if (plano) {
    const clauses = plano.split(/[;\n]+|\.\s+(?=[A-ZÁÉÍÓÚ])/);
    for (const c of clauses) {
      const n = normalize(c);
      const drug = DRUGS.find((d) => new RegExp('\\b' + d).test(n));
      if (!drug) continue;
      if (/\b(suspend|suspender|parar|interromper|evitar|alergi)/.test(n)) continue;
      const miss = [];
      if (!DOSE.test(c)) miss.push('dose');
      if (!FREQ.test(c)) miss.push('posologia');
      if (!DURATION.test(c)) miss.push('duração');
      if (miss.length) w.push({ level: 'medio', msg: `Medicação «${c.trim().slice(0, 60)}»: falta ${miss.join(', ')}.` });
    }
  }

  // 3. Contradições internas em campos do exame
  for (const k of CONTRADICTIONS) {
    const n = normalize(get(k.field));
    if (n && k.a.test(n) && k.b.test(n) && !/\b(od|oe|direit|esquerd)/.test(n)) w.push({ level: 'medio', msg: k.msg });
  }

  // 4. Secções essenciais
  const any = Object.values(note).some((v) => (v || '').trim());
  if (any) {
    if (!diag) w.push({ level: 'info', msg: 'Sem diagnóstico / avaliação.' });
    if (!plano && !get('seguimento')) w.push({ level: 'info', msg: 'Sem plano nem seguimento.' });
  }
  return w;
}
