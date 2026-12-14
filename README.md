<p align="center"><img src="assets/logo.svg" width="96" alt="OtoDita"></p>

# OtoDita — ditado clínico para Otorrinolaringologia

O **OtoDita** (*Oto* + *ditar*) é uma aplicação web local para a consulta de ORL. Passa o ditado do médico, ou a gravação da consulta, para um registo estruturado pronto a **copiar para o SClinico**.

- **Ditado:** dita em tempo real. O texto é organizado automaticamente nas secções do registo ORL (motivo, HDA, antecedentes, otoscopia, rinoscopia, orofaringe, laringoscopia, pescoço, acumetria/vestibular, MCDT, diagnóstico, plano, seguimento).
- **Gravar consulta:** grava a consulta (com consentimento do doente). A transcrição é feita com **Whisper local** e a análise com **IA local** (Ollama / LM Studio), que separa queixas, achados, diagnóstico e plano.
- **Texto para o SClinico:** em formato *SOAP* (predefinido) ou *ORL detalhado*. Pode copiar tudo de uma vez ou bloco a bloco (útil para os campos S/O/A/P).

### Ferramentas de ORL e segurança

- **Audiograma rápido:** introduz os limiares (via aérea e óssea) de OD e OE. A aplicação calcula a média tonal, o grau (BIAP) e o tipo de hipoacusia (transmissão, neurossensorial ou mista) e assinala a configuração descendente, o entalhe nos 4 kHz e a assimetria interaural. Inclui audiometria vocal, timpanograma (A, As, Ad, B, C) e reflexos estapédicos, e desenha o audiograma.
- **Escalas:** SNOT-22, Epworth, THI, DHI (com subescalas) e VHI-10, com pontuação e interpretação automáticas. O doente preenche a versão portuguesa validada; a aplicação regista as respostas.
- **Verificações antes de copiar:** lateralidade incoerente entre diagnóstico, história/exame e plano; medicação sem dose, posologia ou duração; contradições no exame («septo centrado» e «desvio septal»); diagnóstico ou plano em falta. Os avisos de lateralidade pedem confirmação antes de copiar.
- **Sugestões CID-10-CM** para ~60 diagnósticos frequentes de ORL, com lateralidade (ex.: VPPB direito → H81.11). São apenas sugestões: confirme sempre o código.
- **Documentos:** informação clínica para o médico de família, justificação de pedido de MCDT e resumo para o doente, gerados pela IA local (ou por modelo fixo, sem IA).
- **Desfazer** (botão ou Ctrl+Z fora dos campos) depois de organizar, usar a IA, inserir frases ou aplicar ferramentas.

### Personalização (Definições)

- **Textos de exame normal** de cada médico (botão «Normal» e ditado «otoscopia normal»).
- **Frases rápidas** (`secção | nome | texto`): botões no registo; ao ditar, «inserir lavagens nasais».
- **Modelos de consulta:** Hipoacusia, Vertigem/VPPB, Rinologia, SAOS, Voz, pós-operatórios… Cada campo mostra o que documentar e o modelo pode pré-preencher campos. A IA local também recebe o tipo de consulta.
- **Correções personalizadas** (`reconhecido => correto`) para o ditado, as transcrições e a IA.
- **Exportar/importar** tudo num ficheiro .json, para outro computador ou para colegas (sem dados de doentes nem chaves).

## Privacidade

- O OtoDita não tem servidor próprio e não guarda dados clínicos. O áudio fica só na memória do navegador. O rascunho opcional fica em `sessionStorage` e é apagado ao fechar o separador.
- A transcrição com Whisper e a IA (Ollama) correm **no próprio computador**.
- ⚠️ O motor de ditado «Navegador» (Web Speech API do Chrome/Edge) pode enviar o áudio para os servidores do fornecedor do navegador. Para tudo ficar 100% local, escolha em **Definições → Ditado → Whisper local**.
- O motor de transcrição Whisper vem incluído na aplicação (pasta `vendor/`). Só os modelos precisam de ser descarregados uma vez: ver **Funcionar sem internet**.

## Como iniciar

### Windows — `OtoDita.exe` (recomendado)

1. Copie `dist/OtoDita.exe` para o computador (ex.: Ambiente de Trabalho). Não é preciso instalar nada.
2. Faça duplo clique. A aplicação abre numa janela própria (Edge ou Chrome) em `http://localhost:8765`.
3. Mantenha aberta a pequena janela preta «OtoDita» enquanto usa a aplicação. Fechá-la termina o OtoDita.

Notas:
- Na primeira execução, o Windows SmartScreen pode avisar que a aplicação não é reconhecida (o executável não tem assinatura digital). Clique em **Mais informações → Executar mesmo assim**.
- O `.exe` faz de ponte para o Ollama local, por isso **não é preciso configurar `OLLAMA_ORIGINS`**. Basta instalar o Ollama e o modelo.
- Na primeira vez que ditar, autorize o microfone na janela da aplicação.
- Abrir o `.exe` uma segunda vez apenas abre outra janela.

### Alternativa (sem .exe)

Precisa de Python 3 e de Chrome ou Edge.

- **Windows:** duplo clique em `iniciar.bat`
- **macOS/Linux:** `./iniciar.sh`

Abra depois `http://localhost:8765`.

### IA local (recomendado)

1. Instale o [Ollama](https://ollama.com) e descarregue um modelo com bom português:
   ```
   ollama pull qwen2.5:7b
   ```
2. *(Apenas se não usar o `OtoDita.exe`)* Permita pedidos a partir da página do OtoDita:
   - Windows (PowerShell): `setx OLLAMA_ORIGINS "http://localhost:8765"` e reinicie o Ollama
   - macOS: `launchctl setenv OLLAMA_ORIGINS "http://localhost:8765"` e reinicie o Ollama
   - Linux: `OLLAMA_ORIGINS=http://localhost:8765 ollama serve`
3. Em **Definições → IA local**, clique em «Testar ligação». O indicador no canto superior direito fica verde.

Sem IA local, o organizador por regras continua a funcionar. Também funciona com qualquer servidor compatível OpenAI (LM Studio, llama.cpp, vLLM).

### Transcrição de consultas

- **Whisper no navegador** (predefinição, sem instalação). Os modelos `base`, `small` e `large-v3-turbo` usam a GPU (WebGPU) se existir; caso contrário usam a CPU.
- **Servidor Whisper local:** qualquer servidor com o endpoint `/v1/audio/transcriptions` (ex.: faster-whisper-server/speaches). É mais rápido para consultas longas.

### Funcionar sem internet (rede do hospital)

As redes hospitalares bloqueiam muitas vezes o site de onde vêm os modelos Whisper (huggingface.co). Para evitar isso:

1. Num computador com internet, abra o `OtoDita.exe` e vá a **Definições → Transcrição → Descarregar modelos para uso sem internet**. Também pode executar `OtoDita.exe --descarregar-modelos`. Os modelos `base` e `small` (cerca de 1 GB) ficam na pasta `models` junto do `.exe`.
2. Copie o `OtoDita.exe` **e a pasta `models`** (por exemplo numa pen) para o computador da consulta.
3. Nas Definições aparece «✓ Modelo guardado neste computador — funciona sem internet».

Com o `.exe`, o Whisper usa também vários núcleos do processador, o que torna a transcrição mais rápida. Se existir um espelho interno dos modelos, pode indicá-lo com a variável `OTODITA_HF_BASE`.

O ditado em tempo real do navegador (Chrome/Edge) precisa sempre de internet. Sem internet, use o motor **Whisper local** no ditado.

## Comandos de voz (ditado)

| Diga | Efeito |
|---|---|
| «Otoscopia …», «Rinoscopia …», «Laringoscopia …», «Diagnóstico …», «Plano …» | muda de secção |
| «Otoscopia normal», «Rinoscopia sem alterações», «Acumetria normal» … | insere o texto-padrão do exame normal |
| «ponto», «vírgula», «dois pontos», «ponto parágrafo», «nova linha», «barra» | pontuação |
| «apagar última frase» | remove a última frase |
| «inserir» + nome da frase rápida | insere a frase (ex.: «inserir manobra de Epley») |

Sem cabeçalho, cada frase é classificada por termos ORL. Por exemplo, «septo desviado» vai para a rinoscopia e «pedir audiograma» vai para o plano. Os termos mal reconhecidos são corrigidos automaticamente (Rinne, Weber, Dix-Hallpike, CAE, VPPB, timpanograma tipo B, …).

Atalhos: **F2** inicia/para o ditado · **Ctrl+Shift+C** copia tudo para o SClinico · **Ctrl+Z** (fora dos campos) desfaz.

## Estrutura

```
index.html            interface
css/styles.css        estilos (claro/escuro)
js/orl.js             secções, vocabulário ORL, comandos de voz, correções
js/organizer.js       organizador por regras
js/llm.js             IA local (Ollama / compatível OpenAI)
js/dictation.js       ditado (Web Speech ou Whisper)
js/audio.js           gravação e transcrição
js/whisper-worker.js  Whisper no navegador (transformers.js)
js/sclinico.js        formatação e cópia para o SClinico
js/audiogram.js       audiograma, impedancimetria (cálculo e gráfico)
js/scales.js          escalas SNOT-22, Epworth, THI, DHI, VHI-10
js/checks.js          verificações de segurança
js/icd.js             sugestões CID-10-CM
js/custom.js          frases, modelos, correções, exportar/importar
js/documents.js       cartas e resumos
js/tools-ui.js        janelas das ferramentas
vendor/transformers/  transformers.js + motor ONNX (para funcionar sem internet)
assets/logo.svg       logótipo
tests/                testes (npm test)
launcher/             código do OtoDita.exe (Go): servidor local, ponte Ollama, descarregar modelos
dist/OtoDita.exe      executável para Windows
```

### Recompilar o `.exe`

Requer Go 1.22+ e `go install github.com/tc-hib/go-winres@v0.3.3`:

```
VERSION=1.1.0 ./launcher/build.sh
```

## Aviso

O OtoDita é uma ferramenta de apoio à documentação e não é um dispositivo médico. O médico tem sempre de rever o texto gerado antes de o registar.
