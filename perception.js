/**
 * Módulo de percepção do ambiente do bot
 * Coleta informações do mundo Minecraft e formata em linguagem natural
 */

// Importa Vec3 do mineflayer
import { Vec3 } from 'vec3';

/**
 * Coleta o contexto completo do mundo ao redor do bot
 * @param {Object} bot - Instância do mineflayer
 * @returns {Object} - Contexto estruturado
 */
export function coletarContextoMundo(bot) {
  try {
    // ====================================================
    // 1. POSIÇÃO ATUAL
    // ====================================================
    
    const pos = bot.entity.position;
    const x = Math.round(pos.x);
    const y = Math.round(pos.y);
    const z = Math.round(pos.z);
    
    // Bioma atual (getBiome retorna ID numérico, usa registry para nome)
    let bioma = 'desconhecido';
    try {
      const biomaId = bot.world.getBiome(x, y, z);
      // Acessa registry para obter nome do bioma pelo ID
      const biomas = bot.registry?.biomes;
      if (biomas) {
        // Tenta como Map primeiro
        if (biomas.get && typeof biomas.get === 'function') {
          const biomaInfo = biomas.get(biomaId);
          if (biomaInfo?.name) {
            bioma = biomaInfo.name
              .replace('minecraft:', '')
              .replace(/_/g, ' ');
          } else {
            bioma = `bioma ${biomaId}`;
          }
        } 
        // Tenta como array (find por id)
        else if (Array.isArray(biomas)) {
          const biomaInfo = biomas.find(b => b.id === biomaId);
          if (biomaInfo?.name) {
            bioma = biomaInfo.name
              .replace('minecraft:', '')
              .replace(/_/g, ' ');
          } else {
            bioma = `bioma ${biomaId}`;
          }
        }
        // Tenta como objeto (acesso por chave)
        else if (biomas[biomaId]?.name) {
          bioma = biomas[biomaId].name
            .replace('minecraft:', '')
            .replace(/_/g, ' ');
        } else {
          bioma = `bioma ${biomaId}`;
        }
      } else {
        bioma = `bioma ${biomaId}`;
      }
    } catch (e) {
      console.warn('⚠️  Não foi possível obter bioma:', e.message);
    }
    
    // ====================================================
    // 2. BLOCOS AO REDOR (raio 5)
    // ====================================================
    
    const raio = 5;
    const contagemBlocos = {};
    const blocosParaAnalisar = [];
    
    // Coleta todos os blocos no raio
    for (let dx = -raio; dx <= raio; dx++) {
      for (let dy = -raio; dy <= raio; dy++) {
        for (let dz = -raio; dz <= raio; dz++) {
          const blocoX = Math.round(pos.x) + dx;
          const blocoY = Math.round(pos.y) + dy;
          const blocoZ = Math.round(pos.z) + dz;
          
          const bloco = bot.blockAt(new Vec3(blocoX, blocoY, blocoZ));
          if (bloco) {
            const nome = bloco.name;
            contagemBlocos[nome] = (contagemBlocos[nome] || 0) + 1;
            blocosParaAnalisar.push(bloco);
          }
        }
      }
    }
    
    // 5 tipos mais comuns
    const tiposComuns = Object.entries(contagemBlocos)
      .sort(([,a], [,b]) => b - a)
      .slice(0, 5)
      .map(([tipo, contagem]) => ({ tipo, contagem }));
    
    // Verifica perigos: água, lava, fogo
    let perigoAgua = false;
    let perigoLava = false;
    let perigoFogo = false;
    
    for (const bloco of blocosParaAnalisar) {
      if (bloco.name === 'water' || bloco.name === 'flowing_water') {
        perigoAgua = true;
      } else if (bloco.name === 'lava' || bloco.name === 'flowing_lava') {
        perigoLava = true;
      } else if (bloco.name === 'fire') {
        perigoFogo = true;
      }
    }
    
    // Bloco abaixo dos pés (chão) - blockAt espera Vec3
    const blocoChao = bot.blockAt(new Vec3(x, y - 1, z));
    const chao = blocoChao ? blocoChao.name : 'desconhecido';
    
    // ====================================================
    // 3. ENTIDADES PRÓXIMAS (raio 16)
    // ====================================================
    
    const raioEntidades = 16;
    const jogadoresProximos = [];
    const mobsHostis = [];
    const mobsPassivos = [];
    
    // Itera sobre todas as entidades
    for (const entity of Object.values(bot.entities)) {
      // Pula o próprio bot
      if (entity === bot.entity) continue;
      
      // Calcula distância
      const distancia = Math.round(entity.position.distanceTo(pos));
      
      // Só considera se estiver dentro do raio
      if (distancia > raioEntidades) continue;
      
      // Classifica com base nos tipos reais do mineflayer
      if (entity.type === 'player') {
        jogadoresProximos.push({
          nome: entity.username || entity.name || 'Desconhecido',
          distancia
        });
      } else if (entity.type === 'hostile') {
        mobsHostis.push({
          tipo: entity.name || 'mob_desconhecido',
          distancia
        });
      } else if (entity.type === 'animal') {
        mobsPassivos.push({
          tipo: entity.name || 'animal_desconhecido',
          quantidade: 1
        });
      }
      // Items (entity.type === 'other') são ignorados
    }
    
    // Agrupa mobs passivos por tipo
    const passivosAgrupados = {};
    for (const mob of mobsPassivos) {
      passivosAgrupados[mob.tipo] = (passivosAgrupados[mob.tipo] || 0) + 1;
    }
    
    // ====================================================
    // 4. ESTADO DO BOT
    // ====================================================
    
    // Vida
    const vidaAtual = bot.health ? Math.round(bot.health) : 0;
    const vidaMax = bot.entity && bot.entity.maxHealth 
      ? Math.round(bot.entity.maxHealth) 
      : 20;
    
    // Fome
    const fome = bot.food ? Math.round(bot.food) : 0;
    
    // Posição vertical relativa
    const noChao = pos.y === Math.round(pos.y); // Y inteiro = no chão
    const naAgua = blocosParaAnalisar.some(b => b.name === 'water' || b.name === 'flowing_water');
    const noAr = !noChao && !naAgua;
    
    // Hora do dia
    const horaDoDia = getHoraDoDia(bot);
    
    // Chuva
    const chovendo = bot.isRaining === true;
    
    // ====================================================
    // 5. OBJETO CONTEXTO FINAL
    // ====================================================
    
    return {
      posicao: {
        x,
        y,
        z,
        bioma
      },
      blocos: {
        tiposComuns,
        perigos: {
          agua: perigoAgua,
          lava: perigoLava,
          fogo: perigoFogo
        },
        chao
      },
      entidades: {
        jogadores: jogadoresProximos,
        hostis: mobsHostis,
        passivos: Object.entries(passivosAgrupados).map(([tipo, quantidade]) => ({ tipo, quantidade }))
      },
      estado: {
        vida: {
          atual: vidaAtual,
          max: vidaMax
        },
        fome,
        noChao,
        naAgua,
        noAr,
        horaDoDia,
        chovendo
      },
      timestamp: Date.now()
    };
    
  } catch (erro) {
    console.error('❌ Erro ao coletar contexto do mundo:', erro);
    return {
      erro: true,
      mensagem: erro.message,
      timestamp: Date.now()
    };
  }
}

/**
 * Converte objeto de contexto em texto natural em PT-BR
 * @param {Object} contexto - Objeto retornado por coletarContextoMundo()
 * @returns {String} - Texto formatado
 */
export function formatarContexto(contexto) {
  // Verifica se houve erro
  if (contexto.erro) {
    return `❌ Erro ao coletar percepção: ${contexto.mensagem}`;
  }
  
  const { posicao, blocos, entidades, estado } = contexto;
  const partes = [];
  
  // POSIÇÃO
  partes.push(`📍 Estou em x:${posicao.x} y:${posicao.y} z:${posicao.z} no bioma de ${posicao.bioma}.`);
  
  // BLOCOS AO REDOR
  if (blocos.tiposComuns.length > 0) {
    const blocosTxt = blocos.tiposComuns
      .map(b => `${b.tipo}(${b.contagem})`)
      .join(', ');
    partes.push(`🪨 Blocos comuns: ${blocosTxt}.`);
  }
  
  // PERIGOS PRÓXIMOS
  const perigos = [];
  if (blocos.perigos.agua) perigos.push('água');
  if (blocos.perigos.lava) perigos.push('lava');
  if (blocos.perigos.fogo) perigos.push('fogo');
  
  if (perigos.length > 0) {
    partes.push(`⚠️  Perigo próximo: ${perigos.join(', ')}!`);
  }
  
  // CHÃO
  partes.push(`👣 Chão: ${blocoLegivel(blocos.chao)}.`);
  
  // ENTIDADES
  if (entidades.jogadores.length > 0) {
    const jogadoresTxt = entidades.jogadores
      .map(j => `${j.nome}(${j.distancia}m)`)
      .join(', ');
    partes.push(`👥 Jogadores próximos: ${jogadoresTxt}.`);
  } else {
    partes.push(`👥 Nenhum jogador por perto.`);
  }
  
  if (entidades.hostis.length > 0) {
    const hostisTxt = entidades.hostis
      .map(h => `${h.tipo}(${h.distancia}m)`)
      .join(', ');
    partes.push(`☠️  Mobs hostis: ${hostisTxt}.`);
  }
  
  if (entidades.passivos.length > 0) {
    const passivosTxt = entidades.passivos
      .map(p => `${p.tipo}x${p.quantidade}`)
      .join(', ');
    partes.push(`🐾 Animais: ${passivosTxt}.`);
  }
  
  // ESTADO DO BOT
  partes.push(`❤️  Vida: ${estado.vida.atual}/${estado.vida.max}.`);
  partes.push(`🍗 Fome: ${estado.fome}/20.`);
  
  if (estado.naAgua) {
    partes.push(`🌊 Estou na água.`);
  } else if (estado.noAr) {
    partes.push(`🪂 Estou no ar.`);
  }
  
  partes.push(`⏰ É ${estado.horaDoDia}.`);
  
  if (estado.chovendo) {
    partes.push(`🌧️  Chuva.`);
  }
  
  // Junta tudo em uma string
  const texto = partes.join(' ');
  
  // Se ultrapassar 255 caracteres, corta blocos menos importantes
  if (texto.length > 255) {
    return truncarContexto(contexto, partes);
  }
  
  return texto;
}

/**
 * Trunca o contexto para caber em 255 caracteres
 * @param {Object} contexto - Contexto completo
 * @param {Array} partes - Partes já montadas
 * @returns {String} - Texto truncado
 */
function truncarContexto(contexto, partes) {
  // Estratégia: remove blocos comuns se necessário
  const partesBasicas = [];
  
  // Posição (sempre mantém)
  partesBasicas.push(`📍 x:${contexto.posicao.x} y:${contexto.posicao.y} z:${contexto.posicao.z} ${contexto.posicao.bioma}.`);
  
  // Perigos (sempre mantém)
  if (contexto.blocos.perigos.agua || contexto.blocos.perigos.lava || contexto.blocos.perigos.fogo) {
    const perigos = [];
    if (contexto.blocos.perigos.agua) perigos.push('água');
    if (contexto.blocos.perigos.lava) perigos.push('lava');
    if (contexto.blocos.perigos.fogo) perigos.push('fogo');
    partesBasicas.push(`⚠️  Perigo: ${perigos.join(', ')}!`);
  }
  
  // Entidades principais
  if (contexto.entidades.jogadores.length > 0) {
    const j = contexto.entidades.jogadores[0];
    partesBasicas.push(`👥 ${j.nome}(${j.distancia}m)`);
  }
  if (contexto.entidades.hostis.length > 0) {
    const h = contexto.entidades.hostis[0];
    partesBasicas.push(`☠️  ${h.tipo}(${h.distancia}m)`);
  }
  
  // Estado
  partesBasicas.push(`❤️  ${contexto.estado.vida.atual}/${contexto.estado.vida.max} 🍗 ${contexto.estado.fome}/20`);
  partesBasicas.push(`⏰ ${contexto.estado.horaDoDia}`);
  
  const texto = partesBasicas.join(' ');
  
  // Se ainda for muito longo, corta mais
  if (texto.length > 255) {
    return texto.substring(0, 252) + '...';
  }
  
  return texto;
}

/**
 * Converte nome técnico de bioma para nome legível em PT-BR
 * @param {String} biomeName - Nome técnico do bioma
 * @returns {String} - Nome legível
 */
function mapearBioma(biomeName) {
  const mapa = {
    'minecraft:plains': 'planícies',
    'minecraft:forest': 'floresta',
    'minecraft:birch_forest': 'floresta de bétula',
    'minecraft:dark_forest': 'floresta escura',
    'minecraft:swamp': 'pântano',
    'minecraft:jungle': 'floresta tropical',
    'minecraft:desert': 'deserto',
    'minecraft:savanna': 'savana',
    'minecraft:snowy_plains': 'planícies geladas',
    'minecraft:snowy_forest': 'floresta gelada',
    'minecraft:taiga': 'taiga',
    'minecraft:badlands': 'más terras',
    'minecraft:mushroom_fields': 'campo de cogumelos',
    'minecraft:ocean': 'oceano',
    'minecraft:deep_ocean': 'oceano profundo',
    'minecraft:river': 'rio',
    'minecraft:lukewarm_ocean': 'oceano morno',
    'minecraft:warm_ocean': 'oceano quente',
    'minecraft:frozen_ocean': 'oceano congelado',
    'minecraft:cold_ocean': 'oceano frio',
    'minecraft:beach': 'praia',
    'minecraft: snowy_beach': 'praia gelada',
    'minecraft:stony_shore': 'costão',
    'minecraft:mountain': 'montanha',
    'minecraft:gravelly_mountain': 'montanha pedregosa',
    'minecraft:wooded_mountain': 'montanha arborizada',
    'minecraft:snowy_mountain': 'montanha gelada',
    'minecraft:basalt_deltas': 'delta de basalto',
    'minecraft:crimson_forest': 'floresta carmesim',
    'minecraft:warped_forest': 'floresta distorcida',
    'minecraft:nether_wastes': 'deserto do nether',
    'minecraft:soul_sand_valley': 'vale de areia de alma',
    'minecraft:the_end': 'fim',
    'minecraft:small_end_islands': 'ilhas pequenas do fim',
    'minecraft:end_midlands': 'planícies do fim',
    'minecraft:end_highlands': 'altiplanos do fim',
    'minecraft:end_barrens': 'desolação do fim'
  };
  
  return mapa[biomeName] || biomeName.replace('minecraft:', '').replace(/_/g, ' ');
}

/**
 * Retorna a hora do dia como string legível
 * @param {Object} bot - Instância do mineflayer
 * @returns {String} - 'dia', 'noite', 'amanhecer', 'anoitecer'
 */
function getHoraDoDia(bot) {
  // bot.time.timeOfDay contém a hora atual do dia
  const tempo = bot.time?.timeOfDay ?? 0;
  
  // Minecraft: 0 = amanhecer, 6000 = meio-dia, 12000 = anoitecer, 18000 = meia-noite
  // Ciclo de 24k ticks
  
  if (tempo >= 0 && tempo < 6000) {
    return 'amanhecer';
  } else if (tempo >= 6000 && tempo < 12000) {
    return 'dia';
  } else if (tempo >= 12000 && tempo < 18000) {
    return 'anoitecer';
  } else {
    return 'noite';
  }
}

/**
 * Torna nome de bloco mais legível
 * @param {String} nome - Nome técnico do bloco
 * @returns {String} - Nome legível
 */
function blocoLegivel(nome) {
  if (!nome) return 'desconhecido';
  
  const substituicoes = {
    'stone': 'pedra',
    'dirt': 'terra',
    'grass_block': 'grama',
    'oak_planks': 'tábua de carvalho',
    'spruce_planks': 'tábua de abeto',
    'birch_planks': 'tábua de bétula',
    'jungle_planks': 'tábua de jungle',
    'acacia_planks': 'tábua de acácia',
    'dark_oak_planks': 'tábua de carvalho escuro',
    'mangrove_planks': 'tábua de mangue',
    'cobblestone': 'pedregulho',
    'bedrock': 'bedrock',
    'sand': 'areia',
    'gravel': 'cascalho',
    'gold_ore': 'minério de ouro',
    'iron_ore': 'minério de ferro',
    'coal_ore': 'minério de carvão',
    'diamond_ore': 'minério de diamante',
    'emerald_ore': 'minério de esmeralda',
    'wood': 'tronco',
    'oak_log': 'tronco de carvalho',
    'spruce_log': 'tronco de abeto',
    'birch_log': 'tronco de bétula',
    'leaves': 'folhas',
    'oak_leaves': 'folhas de carvalho',
    'glass': 'vidro',
    'water': 'água',
    'lava': 'lava',
    'fire': 'fogo'
  };
  
  return substituicoes[nome] || nome.replace('minecraft:', '').replace(/_/g, ' ');
}