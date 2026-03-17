// ====================================================================
// DEFENSE.JS - Sistema de Defesa do Bot
// ====================================================================
// Monitora ameaças, foge de creepers, luta contra mobs hostis,
// e gerencia estado de saúde do bot.
// ====================================================================

// Importa Vec3 para cálculos de vetor
import { Vec3 } from 'vec3';
import { coletarContextoMundo } from './perception.js';

/**
 * Configura o sistema de defesa do bot
 * @param {Object} bot - Instância do mineflayer
 * @param {Object} goals - Objetivos do pathfinder (GoalNear, etc)
 * @param {Object} controleBehaviors - Controle dos behaviors (para prioridade)
 * @returns {Object} - Controle de defesa (iniciar/parar/toggle)
 */
export function setupDefense(bot, goals, controleBehaviors) {
  // ====================================================
  // ESTADO INTERNO
  // ====================================================
  
  let defesaAtiva = true; // Começa ativado por padrão
  let intervaloMonitor = null; // Intervalo do monitor de ameaças
  let intervaloLimpeza = null; // Limpeza de alertas antigos
  let alertasEnviados = new Map(); // Map: entity.id → timestamp (spam prevention)
  let ultimoAtaque = 0; // Cooldown de ataque (600ms)
  let emCombate = false; // Flag para evitar múltiplas ações simultâneas
  let vidaCriticaNotificada = false; // Evita spam de "vida crítica"
  
  const ALERTA_TTL = 30000; // 30 segundos para esquecer alertas
  const COOLDOW_ATAQUE = 600; // 600ms entre ataques
  const ZONA_CRITICA = 5; // Blocos
  const ZONA_ALERTA = 12; // Blocos
  
  // ====================================================
  // CLASSIFICAÇÃO DE MOBS HOSTIS
  // ====================================================
  
  const MOBS_HOSTIS = new Set([
    'zombie', 'skeleton', 'creeper', 'spider', 'enderman',
    'witch', 'silverfish', 'cave_spider', 'husk', 'drowned',
    'stray', 'phantom', 'slime', 'magma_cube', 'blaze',
    'ghast', 'piglin', 'zombie_pigman', 'vindicator', 'evoker',
    'pillager', 'ravager', 'hoglin', 'zoglin'
  ]);
  
  // ====================================================
  // MONITOR PRINCIPAL DE AMEAÇAS (executa a cada 1s)
  // ====================================================
  
  async function monitorarAmeacas() {
    // Se defesa desativada, não faz nada
    if (!defesaAtiva) return;
    
    // Se bot não está pronto, ignora
    if (!bot || !bot.entity || !bot.entities) return;
    
    try {
      // 1. Verifica vida crítica ANTES de qualquer decisão
      const vida = bot.health;
      const vidaMax = bot.entity?.maxHealth || 20;
      
      if (vida < 8) {
        // MODO FUGITIVO: para de lutar, foge de tudo
        emCombate = false;
        bot.pathfinder?.setGoal(null);
        
        // Se está seguindo alguém, para
        if (controleBehaviors) {
          const estado = controleBehaviors.getEstado?.();
          if (estado?.jogadorSeguindo) {
            console.log('❤️ Vida baixa, parando de seguir para sobreviver!');
            controleBehaviors.pararSeguimento?.();
          }
        }
        
        // Avisa uma vez sobre vida crítica
        if (vida < 5 && !vidaCriticaNotificada) {
          bot.chat('❤️ Vida crítica! Preciso me curar!');
          console.log('❌ Vida crítica:', vida.toFixed(1), '/', vidaMax);
          vidaCriticaNotificada = true;
        }
        
        return; // Não processing mais ameaças se vida muito baixa
      } else {
        // Reset da notificação se vida melhorou
        if (vida >= 8) {
          vidaCriticaNotificada = false;
        }
      }
      
      // 2. Processa entidades diretamente (sem usar coletarContextoMundo)
      const entidades = Object.values(bot.entities)
        .filter(e => e !== bot.entity && e.position);
      
      const posBot = bot.entity.position;
      
      for (const entity of entidades) {
        const dist = Math.round(
          entity.position.distanceTo(posBot)
        );
        if (dist > ZONA_ALERTA) continue;
        
        // Apenas entidades hostiles
        if (entity.type !== 'hostile') continue;
        
        if (dist < ZONA_CRITICA) {
          if (entity.name === 'creeper') {
            await fugirDeCreeper(entity, dist);
            return; // Processa apenas uma ameaça crítica por vez
          } else {
            await lutarContraMob(entity, dist);
            return; // Foca em um alvo por vez
          }
        } else {
          // zona de alerta (5-12 blocos)
          const alertKey = `${entity.name}:${entity.id}`;
          const agora = Date.now();
          const ultimoAlerta = alertasEnviados.get(alertKey);
          
          if (!ultimoAlerta || (agora - ultimoAlerta > ALERTA_TTL)) {
            bot.chat(`👀 ${entity.name} detectado a ${dist} blocos`);
            alertasEnviados.set(alertKey, agora);
            console.log(`⚠️  Alerta: ${entity.name} a ${dist}m`);
          }
        }
      }
      
      // 4. Se não há mais entidades hostis próximas, limpa flag de combate
      const hostisProximas = entidades.filter(e => 
        e.type === 'hostile' && 
        Math.round(e.position.distanceTo(posBot)) <= ZONA_ALERTA
      );
      if (emCombate && hostisProximas.length === 0) {
        console.log('✅ Combate finalizado, área limpa.');
        emCombate = false;
      }
      
    } catch (erro) {
      console.error('❌ Erro no monitor de ameaças:', erro.message);
    }
  }
  
  // ====================================================
  // COMPORTAMENTO: FUGIR DE CREEPER
  // ====================================================
  
  async function fugirDeCreeper(creeper, distancia) {
    try {
      // Se está seguindo alguém, para imediatamente (prioridade)
      if (controleBehaviors?.jogadorSeguindo) {
        console.log('⚠️  Creeper crítico! Parando seguimento para fugir!');
        controleBehaviors.pararSeguimento?.();
      }
      
      // Para qualquer ação atual do pathfinder
      bot.pathfinder?.setGoal(null);
      
      // Calcula direção oposta ao creeper
      const posBot = bot.entity.position;
      const posCreeper = creeper.position;
      
      // Vetor direção: bot → creeper
      const dx = posCreeper.x - posBot.x;
      const dy = posCreeper.y - posBot.y;
      const dz = posCreeper.z - posBot.z;
      
      // Direção oposta (fuga) - normalizada e multiplicada por 20
      const magnitude = Math.sqrt(dx*dx + dy*dy + dz*dz) || 1;
      const fugaX = -(dx / magnitude) * 20;
      const fugaZ = -(dz / magnitude) * 20;
      
      // Destino: 20 blocos na direção oposta (mantém Y atual)
      const destino = new Vec3(
        Math.round(posBot.x + fugaX),
        Math.round(posBot.y),
        Math.round(posBot.z + fugaZ)
      );
      
      // Executa fuga
      const objetivo = new goals.GoalNear(destino.x, destino.y, destino.z, 2);
      bot.pathfinder.setGoal(objetivo);
      
      // Log e notificação
      console.log(`❌ Fugindo de creeper! Distância: ${distancia.toFixed(1)}m`);
      bot.chat('⚠️ Creeper! Correndo!');
      
      emCombate = true;
      
    } catch (erro) {
      console.error('❌ Erro ao fugir de creeper:', erro.message);
    }
  }
  
  // ====================================================
  // COMPORTAMENTO: LUTAR CONTRA MOB HOSTIL
  // ====================================================
  
  async function lutarContraMob(mob, distancia) {
    try {
      // Se está seguindo alguém, para (prioridade de combate)
      if (controleBehaviors?.jogadorSeguindo) {
        console.log('⚔️  Mob hostil próximo! Parando seguimento para combater.');
        controleBehaviors.pararSeguimento?.();
      }
      
      // 1. Equipa melhor arma disponível
      await equiparMelhorArma();
      
      // 2. Olha para o mob
      await bot.lookAt(mob.position);
      
      // 3. Ataca com cooldown
      const agora = Date.now();
      if (agora - ultimoAtaque > COOLDOW_ATAQUE) {
        await bot.attack(mob);
        ultimoAtaque = agora;
        console.log(`🤖 Atacando ${mob.type} a ${distancia.toFixed(1)}m`);
        emCombate = true;
      }
      
    } catch (erro) {
      console.error('❌ Erro no combate:', erro.message);
    }
  }
  
  // ====================================================
  // UTILITÁRIO: Encontrar melhor arma no inventário
  // ====================================================
  
  async function equiparMelhorArma() {
    try {
      const itens = bot.inventory.items();
      if (!itens || itens.length === 0) return;
      
      // Prioridade: espada > machado > qualquer item que cause dano
      const prioridades = [
        'diamond_sword', 'netherite_sword', 'golden_sword', 'iron_sword', 'stone_sword', 'wooden_sword',
        'diamond_axe', 'netherite_axe', 'golden_axe', 'iron_axe', 'stone_axe', 'wooden_axe'
      ];
      
      for (const tipo of prioridades) {
        const arma = itens.find(i => i.name === tipo);
        if (arma) {
          await bot.equip(arma, 'hand');
          console.log(`⚔️  Equipado: ${arma.name}`);
          return;
        }
      }
      
      // Se não encontrou arma específica, equipa qualquer coisa "dano"
      const qualquerArma = itens.find(i => 
        i.name.includes('sword') || i.name.includes('axe') || i.name.includes('pickaxe')
      );
      if (qualquerArma) {
        await bot.equip(qualquerArma, 'hand');
        console.log(`⚔️  Equipado (genérico): ${qualquerArma.name}`);
      }
      
    } catch (erro) {
      console.error('❌ Erro ao equipar arma:', erro.message);
    }
  }
  
  // ====================================================
  // COMANDO CHAT: !defesa (toggle)
  // ====================================================
  
  function onChatDefesa(username, message) {
    const msg = message.toLowerCase().trim();
    
    if (msg === '!defesa') {
      defesaAtiva = !defesaAtiva;
      
      if (defesaAtiva) {
        bot.chat('🛡️  Sistema de defesa ATIVADO');
        console.log('✅ Defesa ativada por', username);
      } else {
        bot.chat('🛡️  Sistema de defesa DESATIVADO');
        console.log('⏸️  Defesa desativada por', username);
        // Ao desativar, limpa flags de combate
        emCombate = false;
        bot.pathfinder?.setGoal(null);
      }
      
      return true; // Comando processado
    }
    
    return false; // Não é comando de defesa
  }
  
  // ====================================================
  // FUNÇÕES PÚBLICAS (tool calling da IA)
  // ====================================================
  
  function toggleDefesa(estado) {
    if (typeof estado === 'boolean') {
      defesaAtiva = estado;
      const status = defesaAtiva ? 'ATIVADO' : 'DESATIVADO';
      console.log(`🛡️  Defesa ${status} via action calling`);
      bot.chat(`🛡️  Sistema de defesa ${status}`);
    }
  }
  
  function iniciarDefesa() {
    if (!defesaAtiva) {
      defesaAtiva = true;
      console.log('🛡️  Defesa iniciada manualmente');
    }
  }
  
  function pararDefesa() {
    if (defesaAtiva) {
      defesaAtiva = false;
      emCombate = false;
      bot.pathfinder?.setGoal(null);
      alertasEnviados.clear();
      console.log('🛡️  Defesa parada manualmente');
    }
  }
  
  // ====================================================
  // INICIALIZAÇÃO
  // ====================================================
  
  console.log('🛡️  Sistema de defesa inicializado.');
  console.log('   Comando: !defesa (toggle on/off)');
  
  // Monitor a cada 1 segundo
  intervaloMonitor = setInterval(monitorarAmeacas, 1000);
  
  // Limpeza periódica de alertas antigos (a cada 60s)
  intervaloLimpeza = setInterval(() => {
    const agora = Date.now();
    for (const [key, timestamp] of alertasEnviados) {
      if (agora - timestamp > ALERTA_TTL) {
        alertasEnviados.delete(key);
      }
    }
  }, 60000);
  
  // ====================================================
  // SHUTDOWN
  // ====================================================
  
  function pararTudo() {
    if (intervaloMonitor) {
      clearInterval(intervaloMonitor);
      intervaloMonitor = null;
    }
    if (intervaloLimpeza) {
      clearInterval(intervaloLimpeza);
      intervaloLimpeza = null;
    }
    alertasEnviados.clear();
    defesaAtiva = false;
    emCombate = false;
    bot.pathfinder?.setGoal(null);
    console.log('🛡️  Sistema de defesa parado.');
  }
  
  // Adiciona método no bot para acesso externo (opcional)
  bot.defense = {
    toggle: toggleDefesa,
    ativar: iniciarDefesa,
    desativar: pararDefesa,
    getEstado: () => ({ defesaAtiva, emCombate })
  };
  
  return {
    // Público
    toggleDefesa,
    iniciarDefesa,
    pararDefesa,
    
    // Interno
    pararTudo,
    getEstado: () => ({ defesaAtiva, emCombate }),
    
    // Para behaviors integrar
    processarChat: onChatDefesa
  };
}