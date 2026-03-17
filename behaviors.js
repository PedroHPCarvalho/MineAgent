// ====================================================================
// BEHAVIORS.JS - Comportamentos de Sobrevivência e Humanização
// ====================================================================
// Este módulo adiciona comportamentos automáticos ao bot do Minecraft
// tornando-o mais "humano" e capaz de sobreviver sozinho.
// ====================================================================

// Importa módulo de integração com IA
import { responderComIA, limparMemoria } from './ai.js';
// Importa módulo de percepção do ambiente
import { coletarContextoMundo, formatarContexto } from './perception.js';

/**
 * Função principal que configura todos os comportamentos no bot
 * @param {Object} bot - Instância do mineflayer bot
 * @param {Object} goals - Objetivos do pathfinder (GoalNear, etc)
 * @returns {Object} - Controle de behaviors para iniciar/parar
 */
export function setupBehaviors(bot, goals) {
  // ============================================================
  // ESTADO INTERNO (privado por closure)
  // ============================================================
  
  // Armazena quem o bot está seguindo atualmente
  let jogadorSeguindo = null;
  
  // Intervalo de atualização de seguimento
  let seguimentoInterval = null;
  
  // Intervalo de monitoramento de comida
  let monitorComidaInterval = null;
  
  // Intervalo de comportamento idle
  let idleInterval = null;
  
  // Flag para controlar se behaviors estão ativos
  let behaviorsAtivos = false;
  
  // Timestamp da primeira tentativa de seguimento (para timeout)
  let seguimentoInicioTimestamp = null;
  
  // Flag para evitar spam de logs de "sem posição"
  let logouSemPosicao = false;
  
  // Flag para controlar se está comendo (evita múltiplas chamadas simultâneas)
  let comendo = false;
  
  // Flag para evitar múltiplas requisições de IA simultâneas
  let processandoIA = false;

  // ============================================================
  // 1. SISTEMA DE SEGUIR JOGADOR
  // ============================================================
  
  /**
   * Inicia o seguimento de um jogador usando pathfinder
   */
  function iniciarSeguimento(nomeJogador) {
    // Validação: se já está seguindo alguém, para primeiro
    if (jogadorSeguindo) {
      console.log(`⚠️  Já estou seguindo ${jogadorSeguindo}. Parando primeiro...`);
      pararSeguimento();
    }
    
    // Procura o jogador na lista de entidades do bot
    // bot.players pode ser um Map ou objeto, então usamos abordagem segura
    let jogador = null;
    
    // Tenta como Map primeiro
    if (bot.players.get) {
      jogador = bot.players.get(nomeJogador);
    } 
    // Se não, tenta como objeto
    else if (bot.players[nomeJogador]) {
      jogador = bot.players[nomeJogador];
    }
    
    // Se ainda não encontrou, busca por nome parcial (case-insensitive)
    if (!jogador) {
      const todosJogadores = bot.players instanceof Map 
        ? Array.from(bot.players.values())
        : Object.values(bot.players);
      
      jogador = todosJogadores.find(p => 
        p && p.username && p.username.toLowerCase() === nomeJogador.toLowerCase()
      );
    }
    
    if (!jogador) {
      console.log(`❌ Jogador ${nomeJogador} não encontrado.`);
      console.log(`🔍 Jogadores online: ${Object.keys(bot.players).join(', ') || 'nenhum'}`);
      return;
    }
    
    jogadorSeguindo = jogador.username;
    seguimentoInicioTimestamp = Date.now();
    logouSemPosicao = false;
    
    // Função que atualiza o destino do pathfinder a cada tick
    const atualizarDestino = () => {
      try {
        if (!jogadorSeguindo) return;
        
        // Verifica timeout (30 segundos sem posição)
        if (seguimentoInicioTimestamp && (Date.now() - seguimentoInicioTimestamp > 30000)) {
          console.log(`⏰ Timeout: Jogador ${jogadorSeguindo} não spawnou após 30s. Parando.`);
          pararSeguimento();
          return;
        }
        
        // Busca a entidade do jogador em bot.entities (onde está a posição real)
        const entidade = Object.values(bot.entities).find(
          e => e.username === jogadorSeguindo
        );
        
        if (!entidade) {
          console.log(`❌ Entidade de ${jogadorSeguindo} não encontrada em bot.entities. Parando.`);
          pararSeguimento();
          return;
        }
        
        // Verifica se a entidade tem posição válida
        if (!entidade.position || !entidade.position.x) {
          // Jogador ainda não spawnou ou está em dimensão alternativa
          // Loga apenas uma vez para evitar spam
          if (!logouSemPosicao) {
            console.log(`⏳ Jogador ${jogadorSeguindo} ainda não tem posição. Aguardando spawn...`);
            logouSemPosicao = true;
          }
          return;
        }
        
        // Reset do timestamp quando conseguir posição
        seguimentoInicioTimestamp = null;
        
        // Cria um objetivo para seguir o jogador a 2 blocos de distância
        const posicaoJogador = entidade.position;
        const objetivo = new goals.GoalNear(
          posicaoJogador.x,
          posicaoJogador.y,
          posicaoJogador.z,
          2 // distância para manter
        );
        
        bot.pathfinder.setGoal(objetivo);
      } catch (erro) {
        console.error('❌ Erro ao atualizar destino de seguimento:', erro);
      }
    };
    
    // Executa imediatamente e depois a cada 500ms
    atualizarDestino();
    seguimentoInterval = setInterval(atualizarDestino, 500);
    
    console.log(`🤖 Começando a seguir ${jogador.username}...`);
  }
  
  /**
   * Para de seguir o jogador atual
   */
  function pararSeguimento() {
    if (jogadorSeguindo) {
      // Limpa o intervalo de atualização
      if (seguimentoInterval) {
        clearInterval(seguimentoInterval);
        seguimentoInterval = null;
      }
      
      // Remove o objetivo atual do pathfinder
      if (bot.pathfinder) {
        bot.pathfinder.setGoal(null);
      }
      
      console.log(`✅ Parei de seguir ${jogadorSeguindo}.`);
      jogadorSeguindo = null;
      seguimentoInicioTimestamp = null;
      logouSemPosicao = false;
    }
  }

  // ============================================================
  // 2. SISTEMA DE MONITORAMENTO DE COMIDA
  // ============================================================
  
  /**
   * Encontra o melhor alimento disponível no inventário
   * @returns {Object|null} - Item do inventário ou null
   */
  function encontrarMelhorComida() {
    const prioridades = [
      'cooked_beef', 'cooked_porkchop', 'cooked_mutton', 
      'cooked_chicken', 'cooked_rabbit', 'cooked_salmon', 
      'cooked_cod', 'golden_apple', 'apple', 'baked_potato', 
      'carrot', 'bread'
    ]
    
    const itens = bot.inventory.items()
    
    for (const prioridade of prioridades) {
      const item = itens.find(i => i.name === prioridade)
      if (item) return item
    }
    
    return null
  }
  
  /**
   * Tenta comer um item do inventário
   * @param {Object} item - Item do inventário para comer
   */
  async function comerItem(item) {
    comendo = true
    try {
      await bot.equip(item, 'hand');
      await bot.consume();
      console.log(`✅ Comi ${item.name}! Fome: ${bot.food}/20`);
      return true;
    } catch (erro) {
      console.error('❌ Erro ao comer:', erro);
      return false;
    } finally {
      comendo = false
    }
  }
  
  /**
   * Monitor contínuo de fome
   */
  function iniciarMonitorComida() {
    monitorComidaInterval = setInterval(async () => {
      try {
        if (!bot || !bot.food) return;
        
        // Evita múltiplas chamadas simultâneas de comerItem
        if (comendo) return;
        
        const fome = bot.food;
        
        // Condição crítica: fome muito baixa
        if (fome < 10) {
          bot.chat('Estou com fome! Alguém tem comida? 🍗');
          console.log(`⚠️  Fome crítica: ${fome.toFixed(1)}/20`);
        }
        
        // Se fome abaixo de 15, tenta comer
        if (fome < 15) {
          const comida = encontrarMelhorComida();
          if (comida) {
            console.log(`🍽️  Encontrei ${comida.name}. Tentando comer...`);
            await comerItem(comida);
          } else {
            console.log(`🍽️  Fome: ${fome.toFixed(1)}/20 mas não tenho comida`);
          }
        }
      } catch (erro) {
        console.error('❌ Erro no monitor de comida:', erro);
      }
    }, 2000); // Verifica a cada 2 segundos
  }
  
  function pararMonitorComida() {
    if (monitorComidaInterval) {
      clearInterval(monitorComidaInterval);
      monitorComidaInterval = null;
    }
  }

  // ============================================================
  // 3. COMPORTAMENTO IDLE (OLHAR ALEATÓRIO)
  // ============================================================
  
  /**
   * Gera ângulos de olhar aleatórios
   * Yaw: 0-360 (rotação horizontal)
   * Pitch: -90 a 90 (rotação vertical)
   */
  function gerarOlharAleatorio() {
    const yaw = Math.random() * 360;
    const pitch = (Math.random() * 180) - 90; // -90 a 90
    return { yaw, pitch };
  }
  
  /**
   * Executa uma ação idle: olha para direção aleatória
   */
  async function executarIdle() {
    if (!bot || !bot.entity) return;
    
    try {
      const { yaw, pitch } = gerarOlharAleatorio();
      
      // Look aceita radianos, mas podemos usar graus para intuitivo
      // mineflayer usa radianos internamente
      await bot.look(yaw * (Math.PI / 180), pitch * (Math.PI / 180), true);
      
      console.log(`🤖 [Idle] Olhando para yaw:${yaw.toFixed(0)}° pitch:${pitch.toFixed(0)}°`);
    } catch (erro) {
      console.error('❌ Erro no comportamento idle:', erro);
    }
  }
  
  /**
   * Agenda próxima ação idle com delay aleatório (10-20s)
   */
  function agendarProximoIdle() {
    if (!behaviorsAtivos) return;
    
    // Verifica se bot está ocioso (sem objetivo ativo)
    const botOcioso = bot.pathfinder && bot.pathfinder.goal === null;
    
    if (botOcioso) {
      // Delay aleatório entre 10 e 20 segundos
      const delay = Math.random() * 10000 + 10000; // 10-20s em ms
      
      idleInterval = setTimeout(() => {
        if (behaviorsAtivos && bot.pathfinder.goal === null) {
          executarIdle().then(() => {
            // Após executar, agenda o próximo
            if (behaviorsAtivos) {
              agendarProximoIdle();
            }
          });
        }
      }, delay);
    } else {
      // Se bot não está ocioso, verifica novamente em breve
      setTimeout(agendarProximoIdle, 1000);
    }
  }
  
  function iniciarIdle() {
    behaviorsAtivos = true;
    agendarProximoIdle();
    console.log('🤖 Comportamento idle iniciado.');
  }
  
  function pararIdle() {
    if (idleInterval) {
      clearTimeout(idleInterval);
      idleInterval = null;
    }
    behaviorsAtivos = false;
    console.log('✅ Comportamento idle parado.');
  }

  // ============================================================
  // 4. COMANDO STATUS (!status)
  // ============================================================
  
  /**
   * Gera mensagem de status formatada
   */
  function gerarStatus() {
    try {
      // Vida
      const vidaAtual = bot.health ? bot.health.toFixed(1) : 'N/A';
      const vidaMax = bot.entity && bot.entity.maxHealth ? bot.entity.maxHealth.toFixed(1) : '20';
      
      // Fome
      const fome = bot.food ? bot.food.toFixed(1) : 'N/A';
      
      // Posição
      const pos = bot.entity.position;
      const x = pos.x.toFixed(1);
      const y = pos.y.toFixed(1);
      const z = pos.z.toFixed(1);
      
      return `📊 Status: ❤️ ${vidaAtual}/${vidaMax} | 🍗 ${fome}/20 | 📍 ${x} ${y} ${z}`;
    } catch (erro) {
      console.error('❌ Erro ao gerar status:', erro);
      return '❌ Erro ao obter status';
    }
  }
  
  // ============================================================
  // 5. PERCEPÇÃO DO AMBIENTE (!olhar / ACTION:olharAoRedor)
  // ============================================================
  
  /**
   * Gera descrição do ambiente baseada nos dados de percepção
   * Usada pelo comando !olhar e pela ação olharAoRedor
   * @returns {string} - Descrição natural em PT-BR
   */
  function gerarDescricaoAmbiente() {
    try {
      const contexto = coletarContextoMundo(bot);
      return formatarContexto(contexto);
    } catch (erro) {
      console.error('❌ Erro ao gerar descrição do ambiente:', erro);
      return '❌ Não consegui ver o que está ao redor no momento.';
    }
  }

  // ============================================================
  // EVENT LISTENERS - Conexão com o chat
  // ============================================================
  
  /**
   * Handler de mensagens de chat - intercepta comandos
   */
  async function onChat(username, message) {
    // DEBUG: Log temporário para verificar eventos de voz
    console.log(`📨 onChat recebeu: username="${username}" message="${message}"`);
    
    // Ignora próprias mensagens
    if (username === bot.username) return;
    
    const msg = message.toLowerCase().trim();
    
    // Comando !seguir
    if (msg === '!seguir') {
      iniciarSeguimento(username);
      return;
    }
    
    // Comando !parar
    if (msg === '!parar') {
      pararSeguimento();
      return;
    }
    
    // Comando !status
    if (msg === '!status') {
      const status = gerarStatus();
      bot.chat(status);
      return;
    }
    
    // Comando !olhar - descreve o ambiente
    if (msg === '!olhar') {
      const descricao = gerarDescricaoAmbiente();
      bot.chat(descricao.substring(0, 255));
      return;
    }
    
    // Comando !ai - integração com LLM
    if (msg.startsWith('!ai ')) {
      // Evita múltiplas requisições simultâneas
      if (processandoIA) {
        bot.chat('⏳ Aguarde, estou processando a pergunta anterior...');
        return;
      }
      
      const pergunta = message.substring(4).trim(); // Remove "!ai " do início
      
      if (!pergunta) {
        bot.chat('❌ Use: !ai [sua pergunta]');
        return;
      }
      
      processandoIA = true;
      bot.chat('🤖 Pensando...');
      
      try {
        // Wrapper para ação status: precisa retornar string
        const acaoStatus = () => gerarStatus();
        
        // Wrapper para ação seguir: captura o username atual
        const acaoSeguir = () => iniciarSeguimento(username);
        
        // Wrapper para ação parar: não precisa de parâmetros
        const acaoParar = pararSeguimento;
        
        // Wrapper para ação olharAoRedor: descreve o ambiente
        const acaoOlhar = () => {
          const descricao = gerarDescricaoAmbiente();
          bot.chat(descricao.substring(0, 255));
          return descricao;
        };
        
        // Objeto de ações disponíveis para a IA
        const acoesDisponiveis = {
          status: acaoStatus,
          seguir: acaoSeguir,
          parar: acaoParar,
          olharAoRedor: acaoOlhar
        };
        
        // PASSANDO bot PARA INJETAR CONTEXTO DINÂMICO
        const resposta = await responderComIA(pergunta, username, acoesDisponiveis, bot);
        // Limita a 255 caracteres (limite do Minecraft chat)
        const respostaFormatada = resposta.length > 255 
          ? resposta.substring(0, 252) + '...' 
          : resposta;
        bot.chat(respostaFormatada);
      } catch (erro) {
        console.error('❌ Erro ao processar comando !ai:', erro);
        bot.chat(`❌ Erro: ${erro.message}`);
      } finally {
        processandoIA = false;
      }
      return;
    }
    
    // Comando !limparIA - limpa memória da conversa
    if (msg === '!limparia') {
      limparMemoria();
      bot.chat('🧹 Memória da IA limpa!');
      return;
    }
  }

  // ============================================================
  // INICIALIZAÇÃO
  // ============================================================
  
  console.log('🤖 Behaviors: Configurando comportamentos...');
  
  // Registra listener de chat
  bot.on('chat', onChat);
  
  // Inicia monitor de comida
  iniciarMonitorComida();
  
  // Inicia comportamento idle
  iniciarIdle();
  
  console.log('✅ Behaviors configurados com sucesso!');
  console.log('   Comandos disponíveis: !seguir, !parar, !status, !olhar, !ai, !limparia');
  
  // ============================================================
  // CONTROLE EXTERNO (funções retornadas)
  // ============================================================
  
  return {
    // ============================================================
    // FUNÇÕES EXPORTADAS PARA TOOL CALLING (AI)
    // ============================================================
    
    /**
     * Gera mensagem de status formatada
     * Usada pela IA quando o jogador pede status
     */
    gerarStatus,
    
    /**
     * Inicia o seguimento de um jogador
     * Usada pela IA quando o jogador pede para ser seguido
     * @param {string} nomeJogador - Nome do jogador a seguir
     */
    iniciarSeguimento,
    
    /**
     * Para de seguir o jogador atual
     * Usada pela IA quando o jogador pede para parar
     */
    pararSeguimento,
    
    // ============================================================
    // CONTROLE EXTERNO (funções retornadas)
    // ============================================================
    
    /**
     * Para todos os behaviors (útil para shutdown)
     */
    pararTudo: () => {
      console.log('🛑 Parando todos os behaviors...');
      pararSeguimento();
      pararMonitorComida();
      pararIdle();
      bot.removeListener('chat', onChat);
      behaviorsAtivos = false;
      console.log('✅ Todos os behaviors parados.');
    },
    
    /**
     * Retorna estado atual para debug
     */
    getEstado: () => ({
      jogadorSeguindo,
      behaviorsAtivos,
      fome: bot.food,
      vida: bot.health
    })
  };
}