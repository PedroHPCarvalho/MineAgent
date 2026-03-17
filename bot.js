// Importação das dependências necessárias
// mineflayer: biblioteca principal para criar bots do Minecraft (ES Module)
// mineflayer-pathfinder: plugin para navegação e pathfinding (CommonJS, requer import especial)
// vec3: biblioteca para manipulação de vetores 3D (usada pelo pathfinder)
// dotenv: carrega variáveis de ambiente do arquivo .env

// CARREGA VARIÁVEIS DE AMBIENTE ANTES DE QUALQUER IMPORTAÇÃO QUE AS USE
import dotenv from 'dotenv';
dotenv.config();

import mineflayer from 'mineflayer';
import { Vec3 } from 'vec3';
import { setupBehaviors } from './behaviors.js';
import { setupDefense } from './defense.js';
import { setupVoiceBridge } from './voice_bridge.js';
import { responderComIA } from './ai.js';

// Configurações do bot para conexão com o servidor Minecraft
const botOptions = {
  host: 'ZeniSMP.play.srv.br',    // IP do servidor fornecido pelo usuário
  port: 25225,                    // Porta do servidor fornecida pelo usuário
  version: '1.21.11',              // Versão do Minecraft do servidor
  username: 'BotTeste',           // Nome de usuário para o bot (modo offline/cracked)
  auth: 'offline',                // Autenticação offline para servidores cracked
};

// Função principal assíncrona que inicializa e configura o bot
async function iniciarBot() {
  try {
    console.log('🤖 Criando instância do bot...');
    
    // Cria a instância do bot com as opções configuradas
    const bot = mineflayer.createBot(botOptions);
    
    // Importação especial para mineflayer-pathfinder (módulo CommonJS)
    const pathfinderPlugin = await import('mineflayer-pathfinder');
    const { pathfinder, Movements, goals } = pathfinderPlugin.default || pathfinderPlugin;
    
    // Adiciona o plugin de pathfinder ao bot
    bot.loadPlugin(pathfinder);
    
    // Variável para armazenar o objeto de movimento personalizado
    let movimentosPadrao;
    
    // Variável para controlar os behaviors
    let controleBehaviors = null;
    
    // Variável para controlar o sistema de defesa
    let controleDefesa = null;
    
    // Evento disparado quando o bot faz login com sucesso no servidor
    bot.on('login', () => {
      console.log('✅ Login realizado com sucesso no servidor!');
      console.log(`📡 Conectado a ${botOptions.host}:${botOptions.port}`);
    });
    
    // Evento disparado quando o bot faz spawn (aparece) no mundo do jogo
    bot.on('spawn', async () => {
      console.log('🌱 Bot spawned no mundo!');
      
      try {
        // Configura os movimentos personalizados considerando a versão do jogo
        movimentosPadrao = new Movements(bot);
        movimentosPadrao.allowSprint = true; // Permite que o bot corra
        
        // Inicializa o pathfinder com o movimento definido
        bot.pathfinder.setMovements(movimentosPadrao);
        
        // ====================================================
        // INICIALIZA BEHAVIORS (comportamentos de sobrevivência)
        // ====================================================
        console.log('🎮 Inicializando behaviors...');
        controleBehaviors = setupBehaviors(bot, goals);
        
        // Inicializa sistema de defesa
        controleDefesa = setupDefense(bot, goals, controleBehaviors);
        
        // Inicializa voice bridge (integração com Python)
        setupVoiceBridge(bot, responderComIA);
        
        console.log('✅ Bot pronto! Behaviors ativos.');
        console.log('   Comandos: !seguir, !parar, !status, !ai, !limparia');
        console.log('   🎤 Interface de voz ativa (voice_input.txt / voice_output.txt)');
        
      } catch (erroSpawn) {
        console.error('❌ Erro durante o spawn:', erroSpawn);
      }
    });
    
    // Evento disparado quando o bot recebe uma mensagem de chat
    bot.on('chat', (username, mensagem) => {
      // Ignora mensagens do próprio bot para evitar loops
      if (username === bot.username) return;
      
      console.log(`💬 [${username}] ${mensagem}`);

      // Comandos simples que o bot pode responder
      if (mensagem.toLowerCase() === '!pos') {
        const pos = bot.entity.position;
        bot.chat(`Minha posição: X:${pos.x.toFixed(1)} Y:${pos.y.toFixed(1)} Z:${pos.z.toFixed(1)}`);
      }
    });
    
    // Evento disparado quando o bot encontra um erro
    bot.on('error', (erro) => {
      console.error('❌ Erro no bot:', erro);
    });
    
    // Evento disparado quando o bot é desconectado do servidor
    bot.on('end', (motivo) => {
      console.log(`🔌 Desconectado do servidor. Motivo: ${motivo}`);
      console.log('🤖 Bot finalizando...');
      
      // Para todos os behaviors antes de limpar listeners
      if (controleBehaviors && controleBehaviors.pararTudo) {
        controleBehaviors.pararTudo();
      }
      
      // Para sistema de defesa
      if (controleDefesa && controleDefesa.pararTudo) {
        controleDefesa.pararTudo();
      }
      
      // Limpa os listeners para evitar memory leaks
      bot.removeAllListeners();
    });
    
    // Keepalive para impedir que o Node.js encerre o processo
    const keepaliveInterval = setInterval(() => {}, 60000);
    
    // Retorna a instância do bot para possível uso externo
    return bot;
    
  } catch (erro) {
    console.error('❌ Falha ao criar o bot:', erro);
    throw erro;
  }
}

// Função para parar o bot graciosamente
async function pararBot(bot) {
  if (!bot) return;
  
  try {
    console.log('🛑 Parando o bot...');
    bot.quit();
    await new Promise(resolve => setTimeout(resolve, 1000));
    console.log('✅ Bot parado com sucesso.');
  } catch (erro) {
    console.error('❌ Erro ao parar o bot:', erro);
  }
}

// Exporta as funções para possível uso em outros módulos (ES Modules)
export { iniciarBot, pararBot };

// Se este arquivo for executado diretamente, inicia o bot
// Inicia o bot diretamente (correção para Windows)
iniciarBot().catch(erro => {
  console.error('💥 Falha crítica ao iniciar o bot:', erro);
  process.exit(1);
});