// OtoDita — escalas e questionários de ORL com pontuação automática.
// As descrições dos itens são resumos para registo das respostas. O doente deve preencher a
// versão portuguesa validada de cada questionário.

const SNOT_OPTS = ['0 — Sem problema', '1 — Muito ligeiro', '2 — Ligeiro', '3 — Moderado', '4 — Grave', '5 — Muito grave'];
const EPW_OPTS = ['0 — Nunca', '1 — Pouca probabilidade', '2 — Moderada probabilidade', '3 — Forte probabilidade'];
const YN_OPTS = [{ v: 4, t: 'Sim' }, { v: 2, t: 'Às vezes' }, { v: 0, t: 'Não' }];
const VHI_OPTS = ['0 — Nunca', '1 — Quase nunca', '2 — Às vezes', '3 — Quase sempre', '4 — Sempre'];

const opts = (labels) => labels.map((t, v) => ({ v, t }));

export const SCALES = [
  {
    id: 'snot22', name: 'SNOT-22', title: 'SNOT-22 — sintomas nasossinusais',
    hint: 'Gravidade de cada sintoma nas últimas 2 semanas.',
    options: opts(SNOT_OPTS),
    items: [
      'Necessidade de assoar o nariz', 'Obstrução / congestão nasal', 'Espirros', 'Rinorreia anterior', 'Tosse',
      'Rinorreia posterior', 'Secreções nasais espessas', 'Sensação de ouvido tapado', 'Tonturas', 'Otalgia',
      'Dor / pressão facial', 'Diminuição do olfato / paladar', 'Dificuldade em adormecer', 'Acordar durante a noite',
      'Falta de uma boa noite de sono', 'Acordar cansado', 'Fadiga durante o dia', 'Diminuição da produtividade',
      'Diminuição da concentração', 'Frustração / irritabilidade', 'Tristeza', 'Embaraço',
    ],
    interpret: (t) => (t <= 7 ? 'sem sintomas significativos' : t <= 20 ? 'ligeiro' : t <= 50 ? 'moderado' : 'grave'),
    max: 110,
  },
  {
    id: 'epworth', name: 'Epworth', title: 'Escala de Sonolência de Epworth',
    hint: 'Probabilidade de adormecer em cada situação.',
    options: opts(EPW_OPTS),
    items: [
      'Sentado a ler', 'A ver televisão', 'Sentado, inativo, num local público (cinema, reunião)',
      'Como passageiro num carro durante 1 hora sem paragem', 'Deitado a descansar à tarde',
      'Sentado a conversar com alguém', 'Sentado calmamente após o almoço (sem álcool)',
      'Num carro parado no trânsito durante alguns minutos',
    ],
    interpret: (t) => (t <= 10 ? 'normal' : t <= 14 ? 'sonolência diurna ligeira' : t <= 17 ? 'sonolência diurna moderada' : 'sonolência diurna grave'),
    max: 24,
  },
  {
    id: 'thi', name: 'THI', title: 'THI — Tinnitus Handicap Inventory',
    hint: 'Impacto do acufeno.',
    options: YN_OPTS,
    items: [
      'Dificuldade de concentração', 'Dificuldade em ouvir os outros', 'Fica zangado(a)', 'Sente-se confuso(a)',
      'Sente-se desesperado(a)', 'Queixa-se muito do acufeno', 'Dificuldade em adormecer', 'Sente que não tem escapatória',
      'Interfere com atividades sociais', 'Sente-se frustrado(a)', 'Sente que tem uma doença terrível',
      'Dificuldade em aproveitar a vida', 'Interfere com o trabalho / tarefas de casa', 'Fica irritável',
      'Dificuldade em ler', 'Fica perturbado(a)', 'Afeta as relações com família e amigos',
      'Dificuldade em desviar a atenção do acufeno', 'Sente que não tem controlo sobre o acufeno', 'Sente-se cansado(a)',
      'Sente-se deprimido(a)', 'Sente-se ansioso(a)', 'Sente que já não consegue lidar com o acufeno',
      'Agrava-se com o stress', 'Sente-se inseguro(a)',
    ],
    interpret: (t) => (t <= 16 ? 'grau 1 — muito ligeiro' : t <= 36 ? 'grau 2 — ligeiro' : t <= 56 ? 'grau 3 — moderado' : t <= 76 ? 'grau 4 — grave' : 'grau 5 — catastrófico'),
    max: 100,
  },
  {
    id: 'dhi', name: 'DHI', title: 'DHI — Dizziness Handicap Inventory',
    hint: 'Impacto das tonturas/vertigem. Subescalas: física (F), emocional (E), funcional (Fu).',
    options: YN_OPTS,
    // P = física, E = emocional, F = funcional
    sub: ['P', 'E', 'F', 'P', 'F', 'F', 'F', 'P', 'E', 'E', 'P', 'F', 'P', 'F', 'E', 'F', 'P', 'E', 'F', 'E', 'E', 'E', 'E', 'F', 'P'],
    items: [
      'Olhar para cima agrava', 'Sente-se frustrado(a)', 'Restringe viagens (trabalho/lazer)',
      'Andar no corredor do supermercado agrava', 'Dificuldade em deitar-se / levantar-se da cama',
      'Restringe atividades sociais', 'Dificuldade em ler', 'Atividades mais exigentes (desporto, dança) agravam',
      'Medo de sair de casa sozinho(a)', 'Sente-se envergonhado(a) perante os outros',
      'Movimentos rápidos da cabeça agravam', 'Evita alturas', 'Virar-se na cama agrava',
      'Dificuldade em tarefas domésticas pesadas', 'Receia que pensem que está embriagado(a)',
      'Dificuldade em andar sozinho(a)', 'Andar no passeio agrava', 'Dificuldade de concentração',
      'Dificuldade em andar em casa às escuras', 'Medo de ficar sozinho(a) em casa', 'Sente-se incapacitado(a)',
      'Afeta as relações com família e amigos', 'Sente-se deprimido(a)', 'Interfere com o trabalho / responsabilidades',
      'Inclinar-se para a frente agrava',
    ],
    interpret: (t) => (t <= 30 ? 'handicap ligeiro' : t <= 60 ? 'handicap moderado' : 'handicap grave'),
    max: 100,
  },
  {
    id: 'vhi10', name: 'VHI-10', title: 'VHI-10 — Voice Handicap Index',
    hint: 'Impacto da alteração da voz.',
    options: opts(VHI_OPTS),
    items: [
      'Os outros têm dificuldade em ouvir-me', 'Têm dificuldade em perceber-me em locais ruidosos',
      'A voz limita a vida pessoal e social', 'Sinto-me posto(a) de parte nas conversas',
      'A voz causa perda de rendimento', 'Tenho de fazer esforço para produzir a voz',
      'A clareza da voz é imprevisível', 'O problema de voz perturba-me', 'A voz faz-me sentir incapacitado(a)',
      'Perguntam-me o que se passa com a minha voz',
    ],
    interpret: (t) => (t > 11 ? 'alterado (> 11)' : 'dentro da normalidade (≤ 11)'),
    max: 40,
  },
];

export const SCALE_BY_ID = Object.fromEntries(SCALES.map((s) => [s.id, s]));

/** Calcula a pontuação; answers = array de valores (null = sem resposta). */
export function scoreScale(id, answers) {
  const s = SCALE_BY_ID[id];
  const vals = s.items.map((_, i) => answers?.[i]);
  const answered = vals.filter((v) => v != null && v !== '').length;
  const total = vals.reduce((a, v) => a + (Number(v) || 0), 0);
  const out = { total, answered, complete: answered === s.items.length, interpretation: s.interpret(total), max: s.max };
  if (s.sub) {
    out.sub = { P: 0, E: 0, F: 0 };
    vals.forEach((v, i) => { out.sub[s.sub[i]] += Number(v) || 0; });
  }
  return out;
}

export function scaleText(id, answers) {
  const s = SCALE_BY_ID[id];
  const r = scoreScale(id, answers);
  let t = `${s.name}: ${r.total}/${r.max} — ${r.interpretation}`;
  if (r.sub) t += ` (física ${r.sub.P}, emocional ${r.sub.E}, funcional ${r.sub.F})`;
  if (!r.complete) t += ` [${r.answered}/${s.items.length} itens respondidos]`;
  return t + '.';
}
