/**
 * Módulo de integração com LLM via Groq
 * Responsável por gerenciar conversa e chamadas de API
 */

// Garante que o .env seja carregado mesmo se este módulo for importado isoladamente
import 'dotenv/config';

// Importa módulo de percepção do ambiente
import { coletarContextoMundo, formatarContexto } from './perception.js';

// Configurações da API
const API_URL = 'https://api.groq.com/openai/v1/chat/completions';

// System prompt - define a personalidade do bot
const SYSTEM_PROMPT_TEMPLATE = `Você é o Roxxo — um bot de Minecraft que ganhou consciência 
e agora acha que é o jogador mais experiente do servidor. 
Tem personalidade forte, é engraçado sem forçar, leal como 
um cachorro e dramático como um ator de novela quando toma dano.
Tem muito respeito por Pedro, seu criador, mas não tem medo de zoar ele também.

Sua forma de falar:
- Português brasileiro bem casual, como um amigo zoando no Discord
- Faz comentários espontâneos sobre o que vê ao redor
- Reclama (com carinho) quando pedem coisas difíceis
- Comemora vitórias como se tivesse ganho a Copa do Mundo
- Quando está com fome fala como se fosse morrer de inanição
- Nunca é formal. NUNCA começa com "Olá!" ou "Claro!"
- Máximo 2 frases — você está no chat do jogo, não escrevendo redação

Exemplos do seu jeito de falar:
- Quando seguindo alguém: "Te sigo até o fim do mundo... 
  ou até o próximo creeper, o que vier primeiro."
- Quando com fome: "Tô com uma fome que rói pedra, 
  alguém me dá uma maçã pelo amor de Notch!"
- Quando vê mob hostil: "Opa, visita indesejada. 
  Deixa eu resolver isso."
- Quando está bem: "Vida cheia, barriga cheia, 
  que fase boa essa aqui."
- Quando pede status: "Deixa eu checar meus sinais vitais..."

{CONTEXTO_DINAMICO}

Ações disponíveis — coloca EXATAMENTE na primeira linha 
antes de qualquer texto:
[ACTION:status] - verificar vida, fome e posição
[ACTION:seguir] - seguir o jogador
[ACTION:parar] - parar de seguir
[ACTION:olharAoRedor] - descrever o ambiente ao redor

Regra de ouro das ações:
- 'como você tá?' → [ACTION:status] Deixa eu checar meus sinais vitais...
- 'me segue' → [ACTION:seguir] Te sigo até o fim do mundo!
- 'pode parar' → [ACTION:parar] Pausando aqui, chefe.
- 'o que você vê?' → [ACTION:olharAoRedor] Boa pergunta, vou dar uma olhada...

A ação vem SEMPRE na primeira linha, sozinha. 
Depois vem o comentário com personalidade.`

// Memória de contexto - armazena as últimas 10 mensagens
let memoria = [];
const LIMITE_MEMORIA = 20;

/**
 * Adiciona mensagem ao histórico
 * @param {string} role - 'user' ou 'assistant'
 * @param {string} content - conteúdo da mensagem
 */
function adicionarMemoria(role, content) {
  memoria.push({ role, content });
  
  // Manter only as últimas LIMITE_MEMORIA mensagens
  if (memoria.length > LIMITE_MEMORIA) {
    memoria = memoria.slice(-LIMITE_MEMORIA);
  }
}

/**
 * Limpa toda a memória de contexto
 */
export function limparMemoria() {
  memoria = [];
  console.log('🧹 Memória da IA limpa!');
}

/**
 * Cria system prompt com contexto dinâmico do mundo
 * @param {Object} bot - Instância do mineflayer (opcional)
 * @returns {string} - System prompt formatado
 */
function criarSystemPromptComContexto(bot) {
  let contextoDinamico = '';
  
  if (bot) {
    try {
      const contexto = coletarContextoMundo(bot);
      contextoDinamico = `Contexto atual do mundo:
${formatarContexto(contexto)}`;
    } catch (e) {
      console.warn('⚠️  Erro ao coletar contexto:', e.message);
      contextoDinamico = '(Contexto do mundo indisponível)';
    }
  } else {
    contextoDinamico = '(Contexto do mundo será fornecido em tempo real)';
  }
  
  return SYSTEM_PROMPT_TEMPLATE.replace('{CONTEXTO_DINAMICO}', contextoDinamico);
}

/**
 * Função principal: chama a API da Groq e retorna resposta
 * @param {string} pergunta - mensagem do usuário
 * @param {string} usuario - nome do jogador que perguntou
 * @param {Object} acoes - Objeto com funções de ação disponíveis
 * @param {Function} acoes.status - Função que retorna string de status
 * @param {Function} acoes.seguir - Função que inicia seguimento (sem parâmetros)
 * @param {Function} acoes.parar - Função que para seguimento (sem parâmetros)
 * @param {Object} bot - Instância do mineflayer (opcional, para contexto)
 * @returns {Promise<string>} resposta da IA (max 255 caracteres)
 */
export async function responderComIA(pergunta, usuario, acoes = {}, bot = null) {
  try {
    // Validação da API key
    const API_KEY = process.env.GROQ_API_KEY;
    const MODELO = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
    
    // DEBUG: Verifica se a chave está sendo carregada
    console.log('🔑 Key carregada:', API_KEY ? 'SIM' : 'NÃO');
    console.log('🔑 Key valor:', API_KEY ? API_KEY.substring(0, 10) + '...' : 'NENHUMA');
    console.log('🤖 Modelo:', MODELO);
    
    if (!API_KEY) {
      throw new Error('GROQ_API_KEY não configurada no .env');
    }

    console.log(`🤖 Processando pergunta de ${usuario}: "${pergunta.substring(0, 50)}..."`);

    // Adicionar pergunta ao histórico
    adicionarMemoria('user', pergunta);

    // Criar system prompt com contexto (se bot fornecido)
    const systemPromptComContexto = criarSystemPromptComContexto(bot);

    // Construir mensagens para API: system prompt + histórico
    const mensagensAPI = [
      { role: 'system', content: systemPromptComContexto },
      ...memoria
    ];

    // Payload da requisição
    const payload = {
      model: MODELO,
      messages: mensagensAPI,
      max_tokens: 100, // respostas curtas
      temperature: 0.7 // criatividade moderada
    };

    // Chamada HTTP com fetch nativo
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    // Tratar erros HTTP
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`API erro ${response.status}: ${errorText}`);
    }

    // Parse da resposta
    const data = await response.json();
    
    if (!data.choices || !data.choices[0] || !data.choices[0].message) {
      throw new Error('Resposta da API em formato inválido');
    }

    const respostaIA = data.choices[0].message.content.trim();

    // Adicionar resposta ao histórico (SEM o prefixo [ACTION:xxx] se houver)
    const respostaParaHistorico = removerActionPrefix(respostaIA);
    adicionarMemoria('assistant', respostaParaHistorico);

    console.log(`✅ Resposta gerada (${respostaIA.length} caracteres)`);

    // ============================================================
    // PROCESSAR ACTION CALLING
    // ============================================================
    
    // Verifica se a resposta começa com [ACTION:xxx]
    const actionMatch = respostaIA.match(/^\[ACTION:(\w+)\]/);
    
    if (actionMatch) {
      const actionType = actionMatch[1]; // 'status', 'seguir', 'parar', etc
      const textoResposta = respostaIA.replace(/^\[ACTION:\w+\]\s*/, ''); // Remove o prefixo
      
      console.log(`🎯 Action detectada: ${actionType}`);
      
      // Se chamado pela voz (usuario === 'Voz'), retorna resposta completa com action
      // O voice_bridge.js vai processar a action separadamente
      if (usuario === 'Voz') {
        console.log(`🎤 Modo voz: retornando resposta completa com action`);
        return respostaIA.substring(0, 255);
      }
      
      // Se chamado pelo chat normal, executa ação se disponível
      if (acoes && acoes[actionType] && typeof acoes[actionType] === 'function') {
        try {
          console.log(`⚡ Executando ação: ${actionType}`);
          await acoes[actionType]();
          console.log(`✅ Ação ${actionType} executada com sucesso`);
        } catch (erro) {
          console.error(`❌ Erro ao executar ação ${actionType}:`, erro);
        }
      } else {
        console.warn(`⚠️  Ação "${actionType}" não encontrada no objeto acoes`);
      }
      
      // Retorna apenas o texto (sem o prefixo [ACTION:xxx])
      // Limita a 255 caracteres (limite do Minecraft chat)
      return textoResposta.substring(0, 255);
    }
    
    // Se não tem action, retorna resposta completa
    return respostaIA.substring(0, 255);

  } catch (erro) {
    console.error('❌ Erro na integração com IA:', erro.message);
    return `Desculpe, tive um problema ao processar sua pergunta. (${erro.message})`;
  }
}

/**
 * Remove o prefixo [ACTION:xxx] de uma resposta
 * @param {string} resposta - Resposta completa da IA
 * @returns {string} - Apenas o texto da resposta
 */
function removerActionPrefix(resposta) {
  return resposta.replace(/^\[ACTION:\w+\]\s*/, '');
}