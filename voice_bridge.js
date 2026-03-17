/**
 * voice_bridge.js - Ponte entre voz (Python) e bot (Node.js)
 * 
 * Funcionamento:
 * 1. Monitora voice_input.txt a cada 500ms
 * 2. Quando arquivo aparece, lê conteúdo
 * 3. Processa como comando !ai [texto] usando responderComIA
 * 4. Salva resposta em voice_output.txt
 * 5. Remove voice_input.txt
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Corrige __dirname em ES Modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Caminhos dos arquivos de voz
const VOICE_INPUT = path.join(__dirname, 'voice_input.txt');
const VOICE_OUTPUT = path.join(__dirname, 'voice_output.txt');

// Intervalo de polling em ms
const POLL_INTERVAL = 500;

// Variável para controlar o último conteúdo processado (evita reprocessamento)
let ultimoConteudo = '';

// Flag para controlar o loop de polling
let pollingAtivo = false;
let pollInterval = null;

/**
 * Inicializa o monitor de arquivo de voz
 * @param {Object} bot - Instância do mineflayer
 * @param {Function} responderComIA - Função de IA (importada de ai.js)
 * @param {string} [usuario='Voz'] - Nome do usuário para comandos de voz
 */
export function setupVoiceBridge(bot, responderComIA, usuario = 'Voz') {
  console.log('🎤 Inicializando voice bridge...');
  
  // Validações
  if (!bot) {
    console.error('❌ Bot não fornecido para voice bridge');
    return;
  }
  
  if (typeof responderComIA !== 'function') {
    console.error('❌ Função responderComIA não fornecida');
    return;
  }
  
  // Inicia polling
  pollingAtivo = true;
  pollInterval = setInterval(() => verificarArquivoVoz(bot, responderComIA, usuario), POLL_INTERVAL);
  
  console.log(`✅ Voice bridge ativo! Monitorando ${VOICE_INPUT}`);
  console.log(`   Respostas serão salvas em ${VOICE_OUTPUT}`);
}

/**
 * Para o monitor de arquivo de voz
 */
export function pararVoiceBridge() {
  if (pollInterval) {
    clearInterval(pollInterval);
    pollingAtivo = false;
    console.log('🛑 Voice bridge parado');
  }
}

/**
 * Verifica se há novo input de voz
 * @param {Object} bot - Instância do bot
 * @param {Function} responderComIA - Função de IA
 * @param {string} usuario - Nome do usuário
 */
async function verificarArquivoVoz(bot, responderComIA, usuario) {
  try {
    // Verifica se arquivo existe
    if (!fs.existsSync(VOICE_INPUT)) {
      return;
    }
    
    // Lê conteúdo
    const conteudo = fs.readFileSync(VOICE_INPUT, 'utf-8').trim();
    
    // Se vazio ou igual ao último processado, ignora
    if (!conteudo || conteudo === ultimoConteudo) {
      return;
    }
    
    console.log(`🎤 Input de voz detectado: "${conteudo.substring(0, 50)}..."`);
    ultimoConteudo = conteudo;
    
    // Processa como comando !ai
    console.log('🧠 Processando com voz...');
    
    try {
      // Chama IA (passa objeto vazio de acoes, pois vamos processar actions separadamente)
      const resposta = await responderComIA(conteudo, usuario, {}, bot);
      
      console.log(`✅ Resposta gerada: "${resposta.substring(0, 80)}..."`);
      
      // ============================================================
      // DETECTA E EXECUTA ACTIONS DA IA
      // ============================================================
      const actionMatch = resposta.match(/\[ACTION:(\w+)\]/);
      if (actionMatch) {
        const action = actionMatch[1].toLowerCase();
        console.log(`🎤 Action de voz detectada: ${action}`);
        
        const comandoMap = {
          'seguir': '!seguir',
          'parar': '!parar',
          'status': '!status',
          'defesa_on': '!defesa',
          'defesa_off': '!defesa',
          'olhar': '!olhar'
        };
        
        const comando = comandoMap[action];
        if (comando) {
          console.log(`🎮 Executando via voz: ${comando}`);
          
          // Pega o nome do último jogador que falou
          // ou usa o primeiro jogador online
          const jogadorAlvo = Object.values(bot.players)
            .find(p => p.username !== bot.username)
            ?.username || usuario;
          
          console.log(`🎮 Emitindo chat: usuario="${jogadorAlvo}" comando="${comando}"`);
          // Emite evento de chat como se o jogador tivesse digitado
          bot.emit('chat', jogadorAlvo, comando);
          console.log(`🎮 Emit enviado!`);
        }
      }

      // Limpa o [ACTION:xxx] do texto antes de salvar
      const respostaLimpa = resposta.replace(/\[ACTION:\w+\]\s*/g, '').trim();
      
      // Salva resposta em voice_output.txt
      fs.writeFileSync(VOICE_OUTPUT, respostaLimpa, 'utf-8');
      console.log(`📝 Resposta salva em ${VOICE_OUTPUT}`);
      
    } catch (erroIA) {
      console.error('❌ Erro ao processar com IA:', erroIA.message);
      
      // Em caso de erro, salva mensagem de erro
      const mensagemErro = `Desculpe, tive um problema: ${erroIA.message}`;
      fs.writeFileSync(VOICE_OUTPUT, mensagemErro, 'utf-8');
    }
    
    // Remove arquivo de input
    fs.unlinkSync(VOICE_INPUT);
    console.log('🗑️  voice_input.txt removido');
    
  } catch (erro) {
    console.error('❌ Erro no voice bridge:', erro.message);
  }
}

/**
 * Limpa arquivos de voz (útil para reiniciar)
 */
export function limparArquivosVoz() {
  try {
    if (fs.existsSync(VOICE_INPUT)) {
      fs.unlinkSync(VOICE_INPUT);
      console.log('🗑️  voice_input.txt removido (limpeza)');
    }
    if (fs.existsSync(VOICE_OUTPUT)) {
      fs.unlinkSync(VOICE_OUTPUT);
      console.log('🗑️  voice_output.txt removido (limpeza)');
    }
    ultimoConteudo = '';
  } catch (erro) {
    console.error('❌ Erro ao limpar arquivos de voz:', erro.message);
  }
}