# Interface de Voz - Configuração

Este documento explica como configurar e usar a interface de voz do bot de Minecraft.

## 📋 Pré-requisitos

- Python 3.8+ instalado
- Node.js funcionando (bot já configurado)
- Microfone disponível

## 🚀 Instalação das Dependências Python

```bash
pip install sounddevice numpy keyboard gtts pygame requests
```

### Notas sobre as dependências:

- **sounddevice**: Captura de áudio em tempo real
  - Pode exigir portaudio no sistema:
    - Windows: geralmente já vem com Python
    - Linux: `sudo apt-get install portaudio19-dev`
    - macOS: `brew install portaudio`
    
- **keyboard**: Captura de teclas (requer permissões no Windows/macOS)
  - No Windows pode precisar executar como administrador

- **gTTS**: Google Text-to-Speech (síntese de voz gratuita)
  - Requer conexão com internet
  - Suporta português nativamente

- **pygame**: Reprodução de áudio MP3
  - Usado para tocar os arquivos gerados pelo TTS

- **requests**: Requisições HTTP
  - Usado para APIs (Groq Whisper, ElevenLabs)

## 🔊 Sistema TTS - Múltiplos Provedores

O sistema agora suporta dois provedores de TTS:

### 1. gTTS (Google Text-to-Speech) - **Padrão**
- Gratuito, requer internet
- Qualidade razoável
- Suporte a português
- Nenhuma configuração adicional necessária

### 2. ElevenLabs - **Premium**
- Requer API key e voice ID
- Qualidade superior, vozes mais naturais
- Configuração no `.env`:
  ```
  TTS_PROVIDER=elevenlabs
  ELEVENLABS_API_KEY=sua_chave_aqui
  ELEVENLABS_VOICE_ID=id_da_voz
  ```
- Se configurado incorretamente, cai automaticamente para gTTS

## 🎮 Como Usar

### 1. Configure o `.env`
```bash
# Copie o exemplo
cp .env.example .env

# Edite com suas configurações
# GROQ_API_KEY já deve estar configurada
# TTS_PROVIDER (padrão: gtts)
# ELEVENLABS_* apenas se usar ElevenLabs
```

### 2. Inicie o Bot Minecraft
```bash
node bot.js
```

### 3. Inicie a Interface de Voz (em outro terminal)
```bash
python voice.py
```

### 4. Controles

| Ação | Tecla |
|------|-------|
| Gravar e enviar comando | Segure NUMPAD 0 |
| Sair da interface | Ctrl+C |

## 🔄 Fluxo de Comunicação

```
┌─────────────┐      ┌──────────────┐      ┌─────────────┐
│   voice.py  │ ──→  │ voice_bridge │ ──→  │   bot.js    │
│   (Python)  │      │   (Node.js)  │      │   (Node)    │
└─────────────┘      └──────────────┘      └─────────────┘
       │                     │                      │
       │ grava áudio         │ lê voice_input.txt  │
       │                     │                      │
       ↓                     ↓                      ↓
┌─────────────┐      ┌──────────────┐      ┌─────────────┐
│ voice_input │      │   responder  │      │    Groq     │
│   .txt      │      │    ComIA     │      │     API     │
└─────────────┘      └──────────────┘      └─────────────┘
       ↑                     │                      │
       │                     │                      │
       │                     ↓                      │
┌─────────────┐      ┌──────────────┐      ┌─────────────┐
│ voice_output│ ←─── │ salva resposta│ ←── │   resposta  │
│   .txt      │      │ em .txt       │      │   da IA     │
└─────────────┘      └──────────────┘      └─────────────┘
       │                     │
       │ lê resposta        │
       ↓                     ↓
┌─────────────┐      ┌──────────────┐
│   TTS fala  │      │  remove      │
│   em voz    │      │ voice_input  │
│   alta      │      │  após ler    │
└─────────────┘      └──────────────┘
```

## 📁 Arquivos de Interface

Ambos os arquivos devem estar no **mesmo diretório**:

- `voice.py` - Script Python principal
- `voice_input.txt` - Criado automaticamente (entrada)
- `voice_output.txt` - Criado automaticamente (saída)

## 🐛 Troubleshooting

### "ModuleNotFoundError"
Instale as dependências com `pip install -r requirements.txt`

### Permissão negada (keyboard)
- Windows: Execute como Administrador
- macOS: Conceda permissões de Accessibility nas Preferências do Sistema

### gTTS não funciona (sem internet)
- Verifique sua conexão com internet
- gTTS requer acesso aos servidores da Google

### ElevenLabs retorna erro
- Verifique se `ELEVENLABS_API_KEY` está correta
- Verifique se `ELEVENLABS_VOICE_ID` existe na sua conta
- O sistema automaticamente cai para gTTS se houver erro

### Bot não responde
1. Verifique se `bot.js` está rodando
2. Verifique se `GROQ_API_KEY` está configurada no `.env`
3. Verifique logs do bot para erros

### Áudio não é capturado
1. Verifique se o microfone está funcionando
2. Teste com `python -m sounddevice` para ver dispositivos
3. Altere `SAMPLE_RATE` se houver problemas

### pygame.mixer.error
- Certifique-se de que o dispositivo de áudio está disponível
- Tente reinstalar pygame: `pip install pygame --force-reinstall`

## ⚙️ Personalização

Edite `voice.py` para ajustar:

```python
MODELO_WHISPER = "tiny"      # tiny, base, small (Groq Whisper)
IDIOMA = "pt"                # idioma da transcrição
TIMEOUT_RESPOSTA = 15        # segundos aguardando resposta
TECLA_GRAVACAO = "num 0"     # tecla para gravar

# Configuração TTS (também no .env):
# TTS_PROVIDER = 'gtts' ou 'elevenlabs'
# ELEVENLABS_API_KEY = 'sua_chave'
# ELEVENLABS_VOICE_ID = 'id_da_voz'
```

## 📝 Exemplos de Comandos de Voz

- "Olá, como você está?" → Bot responde com status
- "Me siga por favor" → Bot começa a seguir
- "Pode parar" → Bot para de seguir
- "O que você está vendo?" → Bot descreve o ambiente
- "Que horas são?" → Bot responde com hora do jogo

## 🔧 Notas Técnicas

### voice_bridge.js
- Monitora `voice_input.txt` a cada 500ms
- Chama `responderComIA(texto)` do `ai.js`
- Salva resposta em `voice_output.txt`
- Remove `voice_input.txt` após processamento

### voice.py
- Gravação com callback assíncrono (baixa latência)
- Transcrição via Groq Whisper API (cloud)
- TTS com múltiplos provedores (gTTS ou ElevenLabs)
- Loop contínuo com feedback visual
- Fallback automático: se ElevenLabs falhar, usa gTTS

### API Keys
- **Groq**: Necessária para transcrição (Whisper)
  - Obtenha em: https://console.groq.com/keys
  - Modelo: whisper-large-v3

- **ElevenLabs**: Opcional, apenas para TTS premium
  - Obtenha API key em: https://elevenlabs.io/app/account
  - Obtenha Voice ID em: https://elevenlabs.io/app/voice-lab
  - Use a voice `Bella' (multilingual) ou similar para português

## 🚨 Segurança

- Arquivos `.txt` são criados/apagados localmente
- Dados de áudio são enviados para:
  - Groq API (transcrição Whisper)
  - Google TTS ou ElevenLabs (síntese de voz)
- Nenhum dado é armazenado permanentemente em servidores externos
- As API keys devem ser mantidas em `.env` (não commitadas)

## 📚 Referências

- [Groq Whisper API](https://console.groq.com/docs/whisper)
- [ElevenLabs API](https://api.elevenlabs.io/docs#/)
- [gTTS Documentation](https://gtts.readthedocs.io/)
- [Mineflayer](https://github.com/PrismarineJS/mineflayer)