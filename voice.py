#!/usr/bin/env python3
"""
voice.py - Interface de voz para o bot de Minecraft
Permite controlar o bot usando comandos de voz via tecla NUMPAD 0

Fluxo:
1. Segura NUMPAD 0 → grava áudio do microfone
2. Solte NUMPAD 0 → Whisper transcreve para texto
3. Texto é salvo em voice_input.txt
4. Bot.js (voice_bridge.js) lê o arquivo e processa
5. Resposta é salva em voice_output.txt
6. Este script lê a resposta e fala em voz alta

Dependências: sounddevice, numpy, keyboard, gtts, pygame, requests
Instalação: pip install sounddevice numpy keyboard gtts pygame requests
"""

import sounddevice as sd
import numpy as np
import keyboard
import time
import os
import asyncio
import pygame
import tempfile
from pathlib import Path
from gtts import gTTS
import requests
from dotenv import load_dotenv

# Carrega variáveis de ambiente
load_dotenv()
GROQ_API_KEY = os.getenv('GROQ_API_KEY')

# ====================================================
# CONFIGURAÇÕES
# ====================================================
MODELO_WHISPER = "tiny"  # tiny: rápido, base: médio, small: melhor
SAMPLE_RATE = 16000  # taxa de amostragem para gravação
IDIOMA = "pt"  # português para transcrição
TIMEOUT_RESPOSTA = 15  # segundos aguardando resposta do bot
TECLA_GRAVACAO = "num 0"  # tecla do numpad zero

# ====================================================
# CONFIGURAÇÃO TTS - MÚLTIPLOS PROVEDORES
# ====================================================
# Opções: "gtts" ou "elevenlabs"
TTS_PROVIDER = os.getenv('TTS_PROVIDER', 'gtts')
ELEVENLABS_API_KEY = os.getenv('ELEVENLABS_API_KEY', '')
ELEVENLABS_VOICE_ID = os.getenv('ELEVENLABS_VOICE_ID', '')

# Caminhos dos arquivos (na mesma pasta deste script)
BASE_DIR = Path(__file__).parent
VOICE_INPUT = BASE_DIR / "voice_input.txt"
VOICE_OUTPUT = BASE_DIR / "voice_output.txt"

print(f"📁 Pasta do script: {BASE_DIR}")
print(f"📄 Arquivos: {VOICE_INPUT.name} → {VOICE_OUTPUT.name}")
print(f"🔊 TTS Provider: {TTS_PROVIDER}")

# ====================================================
# INICIALIZAÇÃO
# ====================================================
print("🎤 Interface de voz do Bot Minecraft")

print("\n" + "="*60)
print("🎮 INSTRUÇÕES:")
print(f"   • Segure a tecla '{TECLA_GRAVACAO}' para gravar")
print("   • Solte para enviar e aguardar resposta")
print("   • Pressione 'Ctrl+C' para sair")
print("="*60 + "\n")


# ====================================================
# FUNÇÕES TTS
# ====================================================
def limpar_texto(texto):
    """Remove emojis e limita tamanho do texto para TTS"""
    import re
    # Remove emojis e caracteres especiais, mantém letras, números, espaços e pontuação básica
    texto = re.sub(r'[^\w\s.,!?;:áéíóúâêîôûãõàèìòùäëïöüçñ-]', '', texto)
    # Limita a 200 caracteres
    return texto[:200].strip()


def limpar_texto_tts(texto):
    """Remove caracteres especiais e normaliza texto para TTS"""
    import re
    texto = re.sub(
        r'[^\w\s.,!?;:áéíóúâêîôûãõàèìòùäëïöüçñ\-]',
        '',
        texto
    )
    texto = re.sub(r'\s+', ' ', texto).strip()
    return texto[:300]


async def falar(texto):
    """Fala o texto em voz alta usando o provedor configurado"""
    texto = limpar_texto_tts(texto)
    texto_curto = texto[:80] + (
        '...' if len(texto) > 80 else ''
    )
    print(
        f"[{TTS_PROVIDER}]",
        "Falando:",
        f"'{texto_curto}'"
    )
    
    if TTS_PROVIDER == 'elevenlabs':
        await falar_elevenlabs(texto)
    else:
        await falar_gtts(texto)


async def  falar_gtts(texto):
    """Fala usando Google TTS (provedor padrão)"""
    caminho = None
    try:
        tts = gTTS(text=texto, lang='pt', slow=False)
        with tempfile.NamedTemporaryFile(
            suffix=".mp3", delete=False,
            dir=tempfile.gettempdir()
        ) as f:
            caminho = f.name
        tts.save(caminho)
        tamanho = os.path.getsize(caminho)
        print(f"✅ gTTS gerado! {tamanho} bytes")
        pygame.mixer.init()
        pygame.mixer.music.load(caminho)
        pygame.mixer.music.play()
        while pygame.mixer.music.get_busy():
            pygame.time.wait(100)
        pygame.mixer.quit()
    except Exception as e:
        print(f"❌ Erro gTTS: {type(e).__name__}: {e}")
    finally:
        if caminho and os.path.exists(caminho):
            try:
                os.unlink(caminho)
            except Exception:
                pass


async def falar_elevenlabs(texto):
    """Fala usando ElevenLabs API (provedor premium)"""
    if not ELEVENLABS_API_KEY:
        print("❌ ELEVENLABS_API_KEY não configurada no .env")
        print("⚠️  Usando gTTS como fallback...")
        await falar_gtts(texto)
        return
    
    caminho = None
    try:
        # Chama API do ElevenLabs
        response = requests.post(
            f'https://api.elevenlabs.io/v1/text-to-speech/{ELEVENLABS_VOICE_ID}',
            headers={
                'xi-api-key': ELEVENLABS_API_KEY,
                'Content-Type': 'application/json'
            },
            json={
                'text': texto,
                'model_id': 'eleven_multilingual_v2',
                'voice_settings': {
                    'stability': 0.5,
                    'similarity_boost': 0.75,
                    'style': 0.3,
                    'use_speaker_boost': True
                }
            },
            timeout=15
        )
        
        if response.status_code != 200:
            print(f"❌ ElevenLabs erro {response.status_code}")
            print("⚠️  Usando gTTS como fallback...")
            await falar_gtts(texto)
            return
        
        # Salva e toca o áudio
        with tempfile.NamedTemporaryFile(
            suffix=".mp3", delete=False,
            dir=tempfile.gettempdir()
        ) as f:
            caminho = f.name
            f.write(response.content)
        
        tamanho = os.path.getsize(caminho)
        print(f"✅ ElevenLabs gerado! {tamanho} bytes")
        
        pygame.mixer.init()
        pygame.mixer.music.load(caminho)
        pygame.mixer.music.play()
        while pygame.mixer.music.get_busy():
            pygame.time.wait(100)
        pygame.mixer.quit()
        
    except Exception as e:
        print(f"❌ Erro ElevenLabs: {type(e).__name__}: {e}")
        print("⚠️  Usando gTTS como fallback...")
        await falar_gtts(texto)
    finally:
        if caminho and os.path.exists(caminho):
            try:
                os.unlink(caminho)
            except Exception:
                pass


# ====================================================
# FUNÇÕES EXISTENTES (mantidas)
# ====================================================
def gravar_audio():
    """Grava áudio enquanto a tecla estiver pressionada"""
    print("\n🎤 Gravando... (solte NUMPAD 0 para enviar)")
    
    audio_chunks = []
    
    def callback(indata, frames, time, status):
        if status:
            print(f"⚠️  Status do stream: {status}")
        audio_chunks.append(np.frombuffer(indata, dtype=np.int16).copy())
    
    try:
        with sd.RawInputStream(samplerate=SAMPLE_RATE,
                               channels=1,
                               dtype='int16',
                               callback=callback):
            while keyboard.is_pressed(TECLA_GRAVACAO):
                time.sleep(0.05)
                
    except Exception as e:
        print(f"❌ Erro na gravação: {e}")
        return None
    
    if not audio_chunks:
        print("⚠️  Nenhum áudio captado")
        return None
    
    audio = np.concatenate(audio_chunks, axis=0)
    print(f"✅ Gravação finalizada ({len(audio)} amostras)")
    return audio


def transcrever_audio(audio):
    """Transcreve áudio usando Groq Whisper Large V3 API"""
    print("⏳ Transcrevendo com Groq Whisper Large V3...")
    
    try:
        # Salva áudio temporariamente como WAV
        import wave
        
        caminho_wav = tempfile.mktemp(suffix='.wav')
        
        with wave.open(caminho_wav, 'wb') as wav_file:
            wav_file.setnchannels(1)
            wav_file.setsampwidth(2)  # 16-bit
            wav_file.setframerate(SAMPLE_RATE)
            wav_file.writeframes(audio.astype(np.int16).tobytes())
        
        # Chama API do Groq
        with open(caminho_wav, 'rb') as f:
            response = requests.post(
                'https://api.groq.com/openai/v1/audio/transcriptions',
                headers={
                    'Authorization': f'Bearer {GROQ_API_KEY}'
                },
                files={
                    'file': ('audio.wav', f, 'audio/wav')
                },
                data={
                    'model': 'whisper-large-v3',
                    'language': 'pt',
                    'response_format': 'text'
                }
            )
        
        # Remove arquivo temporário
        os.unlink(caminho_wav)
        
        if response.status_code != 200:
            print(f"❌ Erro na API: {response.status_code} {response.text}")
            return None
        
        texto = response.text.strip()
        
        if not texto:
            print("⚠️  Nenhum texto detectado")
            return None
        
        print(f"📝 Você disse: \"{texto}\"")
        return texto
        
    except Exception as e:
        print(f"❌ Erro na transcrição: {type(e).__name__}: {e}")
        return None


def salvar_input(texto):
    """Salva texto em voice_input.txt"""
    try:
        with open(VOICE_INPUT, 'w', encoding='utf-8') as f:
            f.write(texto)
        print(f"✅ Salvo em {VOICE_INPUT.name}")
    except Exception as e:
        print(f"❌ Erro ao salvar input: {e}")


def aguardar_resposta():
    """Aguarda aparecer voice_output.txt com resposta do bot"""
    print("⏳ Aguardando resposta do bot...", end="", flush=True)
    
    inicio = time.time()
    
    while time.time() - inicio < TIMEOUT_RESPOSTA:
        if VOICE_OUTPUT.exists():
            try:
                with open(VOICE_OUTPUT, 'r', encoding='utf-8') as f:
                    resposta = f.read().strip()
                
                print(f"\n✅ Resposta recebida ({time.time() - inicio:.1f}s)")
                return resposta
            except Exception as e:
                print(f"\n❌ Erro ao ler resposta: {e}")
                return None
        
        print(".", end="", flush=True)
        time.sleep(0.5)
    
    print(f"\n⏰ Timeout ({TIMEOUT_RESPOSTA}s) - nenhuma resposta recebida")
    return None


def limpar_resposta():
    """Remove voice_output.txt após processamento"""
    try:
        if VOICE_OUTPUT.exists():
            VOICE_OUTPUT.unlink()
            print("🗑️  voice_output.txt removido")
    except Exception as e:
        print(f"❌ Erro ao remover output: {e}")


def loop_principal():
    """Loop principal: aguarda tecla, grava, processa, fala"""
    print("\n" + "🎤" * 30)
    print("🤖 Sistema de voz pronto!")
    print(f"📢 Pressione e segure '{TECLA_GRAVACAO}' para falar com o bot")
    print("🛑 Pressione Ctrl+C para sair")
    print("🎤" * 30 + "\n")
    
    try:
        while True:
            keyboard.wait(TECLA_GRAVACAO)
            
            audio = gravar_audio()
            if audio is None:
                print("⚠️  Nenhum áudio Gravado, tente novamente")
                continue
            
            texto = transcrever_audio(audio)
            if not texto:
                print("⚠️  Nenhum texto detectado, tente novamente")
                continue
            
            salvar_input(texto)
            
            resposta = aguardar_resposta()
            if resposta:
                # Limpa o texto antes de falar
                resposta_limpa = limpar_texto(resposta)
                asyncio.run(falar(resposta_limpa))
                limpar_resposta()
            else:
                print("⚠️  Nenhuma resposta do bot")
            
            print("\n" + "🎤"*30)
            print("📢 Pronto para próximo comando!")
            print(f"📢 Pressione '{TECLA_GRAVACAO}' novamente")
            print("🎤"*30 + "\n")
            
            time.sleep(0.1)  # Pequena pausa para evitar CPU alta
            
    except KeyboardInterrupt:
        print("\n\n🛑 Encerrando interface de voz...")
    except Exception as e:
        print(f"\n💥 Erro inesperado: {e}")
    finally:
        print("✅ Sistema de voz finalizado")


# ====================================================
# PONTO DE ENTRADA
# ====================================================
if __name__ == "__main__":
    loop_principal()