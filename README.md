# 🤖 MineAI Bot — Agente de IA para Minecraft

> Projeto educacional para aprender conceitos de Agentes de IA na prática, usando Minecraft como ambiente de testes.

---

## 💡 Motivação

Este projeto nasceu de uma pergunta simples: **como agentes de IA realmente funcionam por dentro?**

Em vez de estudar conceitos no papel, a ideia foi construir um agente real do zero — com percepção do ambiente, memória, tomada de decisão e execução de ações — usando o Minecraft como laboratório vivo. Cada feature implementada representa um conceito fundamental de IA aplicado na prática.

O resultado é um bot que:
- **Vê** o mundo ao redor (percepção ambiental)
- **Pensa** usando um LLM real (raciocínio com linguagem natural)
- **Age** de forma autônoma (tool calling e execução de ações)
- **Ouve** e **fala** com o jogador (interface de voz completa)
- **Sobrevive** sozinho (sistema de defesa e alimentação)

---

## 🎯 Conceitos de IA Aprendidos

### 1. LLM — Large Language Model
O cérebro do bot. Modelos como Llama 3.3 70B são redes neurais que aprenderam padrões de linguagem em bilhões de textos. Não "pensam" — calculam probabilidades do próximo token. Entender isso explica por que modelos maiores seguem instruções melhor.

### 2. Prompt Engineering
A arte de comunicar com LLMs eficientemente. O bot usa um **system prompt** com personalidade definida, exemplos de comportamento (few-shot) e regras explícitas. Na prática: quanto mais claro e estruturado o prompt, mais previsível o comportamento.

### 3. Tool Calling / Function Calling
O mecanismo que transforma um chatbot em um **agente**. O LLM decide executar ações reais (`[ACTION:seguir]`, `[ACTION:status]`) baseado no contexto. É o que diferencia "responder texto" de "agir no mundo".

### 4. Context Window e Memória
O LLM só processa o que está na janela de contexto atual. O bot implementa **memória de curto prazo** (array das últimas N mensagens) e **contexto dinâmico** (estado atual do mundo injetado no prompt). Sem isso, cada resposta seria sem contexto.

### 5. Loop ReAct — Perceber, Raciocinar, Agir
O padrão fundamental de agentes modernos:
```
Perceber ambiente → Raciocinar com LLM → Agir com ferramentas → Observar resultado → Repetir
```
No bot: `perception.js` coleta o contexto → `ai.js` raciocina → `behaviors.js` executa ações.

### 6. STT e TTS — Interface de Voz
- **Speech-to-Text**: Groq Whisper Large V3 transcreve voz em texto com alta precisão em português
- **Text-to-Speech**: gTTS converte respostas em áudio
- **Comunicação entre processos**: Python e Node.js se comunicam via arquivos (`voice_input.txt` / `voice_output.txt`)

---

## 🏗️ Arquitetura

```
┌─────────────────────────────────────────────────────────┐
│                      voice.py (Python)                   │
│  Microfone → Groq Whisper STT → voice_input.txt         │
│  voice_output.txt → gTTS → Caixas de som                │
└──────────────────────┬──────────────────────────────────┘
                       │ arquivos txt
┌──────────────────────▼──────────────────────────────────┐
│                    Node.js Bot                           │
│                                                         │
│  voice_bridge.js ──► ai.js ──► behaviors.js             │
│       │               │              │                  │
│  Detecta input    LLM + Memória   Executa ações         │
│                       │                                 │
│  perception.js ───────┘                                 │
│  Contexto do mundo                                      │
│                                                         │
│  defense.js                                             │
│  Sistema de defesa                                      │
│                                                         │
│  bot.js ──► Servidor Minecraft (mineflayer)             │
└─────────────────────────────────────────────────────────┘
```

---

## 📁 Estrutura de Arquivos

```
MineProjetct/
├── bot.js              # Conexão com o servidor, eventos principais
├── behaviors.js        # Comportamentos: seguir, comer, idle, status
├── ai.js               # Integração com LLM via Groq API
├── perception.js       # Percepção ambiental: blocos, entidades, clima
├── defense.js          # Sistema de defesa: fuga de creeper, combate
├── voice_bridge.js     # Ponte Node.js ↔ Python via arquivos
├── voice.py            # Interface de voz: STT (Whisper) + TTS (gTTS)
├── .env                # Variáveis de ambiente (não commitado)
├── .env.example        # Template das variáveis necessárias
├── .clinerules         # Contexto do projeto para o Cline AI
└── requirements.txt    # Dependências Python
```

---

## ⚙️ Funcionalidades

### 🧠 Inteligência Artificial
- Responde em linguagem natural via LLM (Groq Llama 3.3 70B)
- Personalidade definida: casual, engraçado, leal
- Memória de curto prazo das últimas conversas
- Contexto dinâmico: a IA sabe onde está e o que vê ao redor
- Tool calling via padrão `[ACTION:xxx]`

### 👁️ Percepção do Ambiente
- Posição atual e bioma
- Blocos mais comuns em raio de 5 blocos
- Detecção de perigos: lava, água, fogo
- Entidades próximas: jogadores, mobs hostis, animais
- Estado do bot: vida, fome, hora do dia, chuva

### 🎮 Comportamentos
- `!seguir` — segue o jogador usando pathfinding A*
- `!parar` — para de seguir
- `!status` — reporta vida, fome e posição
- `!olhar` — descreve o ambiente ao redor
- `!ai [mensagem]` — conversa com a IA
- `!defesa` — toggle do sistema de defesa
- Idle: olha em direções aleatórias a cada 10-20s
- Auto-comer: come automaticamente quando com fome
- Pede comida no chat quando faminto demais

### 🛡️ Sistema de Defesa
- Foge de creepers automaticamente
- Luta contra outros mobs hostis
- Equipa a melhor arma disponível
- Para de lutar quando vida está crítica
- Alertas no chat quando mobs se aproximam

### 🎤 Interface de Voz
- Segura NUMPAD 0 para gravar
- Groq Whisper Large V3 para transcrição (alta precisão em PT-BR)
- gTTS para resposta em voz
- Suporte a ElevenLabs como TTS premium (configurável via .env)
- Fallback automático entre provedores TTS

---

## 🛠️ Stack Tecnológica

### Node.js (Bot)
| Tecnologia | Uso |
|---|---|
| `mineflayer` | Controle do bot no Minecraft |
| `mineflayer-pathfinder` | Navegação e pathfinding A* |
| `vec3` | Cálculos de coordenadas 3D |
| `dotenv` | Variáveis de ambiente |
| Fetch nativo | Chamadas à API do LLM |

### Python (Voz)
| Tecnologia | Uso |
|---|---|
| `sounddevice` | Captura de áudio do microfone |
| `numpy` | Processamento do sinal de áudio |
| `keyboard` | Detecção da tecla de gravação |
| `gTTS` | Text-to-Speech |
| `pygame` | Reprodução de áudio |
| `requests` | Chamada à API Groq Whisper |

### APIs e Modelos
| Serviço | Uso | Custo |
|---|---|---|
| Groq — Llama 3.3 70B | LLM principal do bot | Gratuito* |
| Groq — Whisper Large V3 | Transcrição de voz | Gratuito* |
| OpenRouter | Modelos alternativos | Gratuito* |
| ElevenLabs | TTS premium (opcional) | Free tier |

*Sujeito aos limites do plano gratuito

---

## 🚀 Como Rodar

### Pré-requisitos
- Node.js 18+
- Python 3.11+
- Conta no [Groq](https://console.groq.com) (gratuita)
- Servidor Minecraft Java Edition

### 1. Clone o repositório
```bash
git clone https://github.com/seu-usuario/minecraft-ai-bot
cd minecraft-ai-bot
```

### 2. Instale as dependências Node.js
```bash
npm install
```

### 3. Instale as dependências Python
```bash
pip install -r requirements.txt
```

### 4. Configure as variáveis de ambiente
```bash
cp .env.example .env
```

Edite o `.env`:
```env
# LLM
GROQ_API_KEY=sua_chave_groq
GROQ_MODEL=llama-3.3-70b-versatile

# TTS (opcional: gtts ou elevenlabs)
TTS_PROVIDER=gtts
ELEVENLABS_API_KEY=sua_chave_elevenlabs
ELEVENLABS_VOICE_ID=id_da_voz
```

### 5. Configure o servidor no bot.js
```javascript
const botOptions = {
  host: 'seu-servidor.com',
  port: 25565,
  version: '1.21.1',
  username: 'AIBot',
  auth: 'offline'  // para servidores sem autenticação Mojang
}
```

### 6. Rode o bot
**Terminal 1 — Bot:**
```bash
node bot.js
```

**Terminal 2 — Interface de voz (opcional):**
```bash
python voice.py
```

---

## 🎤 Usando a Interface de Voz

1. Com `python voice.py` rodando, segure **NUMPAD 0**
2. Fale o comando (ex: "me segue", "qual seu status", "o que você vê?")
3. Solte a tecla
4. O bot responde no chat do Minecraft E em voz alta

---

## 💬 Comandos de Chat

| Comando | Descrição |
|---|---|
| `!ai [mensagem]` | Conversa com a IA em linguagem natural |
| `!seguir` | Bot começa a te seguir |
| `!parar` | Bot para de seguir |
| `!status` | Exibe vida, fome e posição |
| `!olhar` | Bot descreve o ambiente ao redor |
| `!defesa` | Liga/desliga o sistema de defesa |
| `!limparia` | Limpa a memória da conversa |

---

## 📚 O que Aprendi

Este projeto foi desenvolvido com foco em aprendizado — não apenas codificar, mas entender os fundamentos de IA aplicados na prática:

- **Por que modelos maiores seguem melhor instruções** — testado comparando Llama 8B vs 70B
- **Como context window afeta o comportamento** — o bot "esquecia" coisas quando a conversa ficava longa
- **Tool calling manual vs nativo** — implementei o padrão `[ACTION:xxx]` antes de estudar a API oficial
- **Comunicação entre processos** — Python e Node.js via arquivos, introdução natural a filas e mensageria
- **Prompt engineering na prática** — cada melhoria de comportamento começava com uma melhoria no prompt
- **Rate limits e gestão de APIs** — aprendi a trabalhar com múltiplos provedores e fallbacks

---

## 🔮 Possíveis Próximas Evoluções

- [ ] Mineração autônoma com planejamento multi-etapas
- [ ] Memória longa com RAG e banco de dados vetorial
- [ ] Multi-agentes: um planeja, outro executa
- [ ] Fine-tuning com dados de conversas do próprio servidor
- [ ] Jarvis pessoal baseado na mesma arquitetura

---

## 📄 Licença

MIT — sinta-se livre para usar, modificar e aprender com este projeto.

---

> **Nota:** Este projeto foi desenvolvido com fins educacionais para aprender conceitos de Agentes de IA. O Minecraft foi escolhido como ambiente por ter uma API rica para bots (`mineflayer`) que permite testar percepção, tomada de decisão e execução de ações em tempo real.
