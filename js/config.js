/* =========================================================
   DADOS DA BARBEARIA — edite só este arquivo.
   ========================================================= */
window.CONFIG = {
  nome: 'Barbearia Novo Estilo',
  endereco: 'R. São Felicíssimo, 20, Betânia, Belo Horizonte - MG',
  nota: '5.0',
  totalAvaliacoes: 290,

  // Só números com DDI e DDD, ex.: '5531999999999'. Vazio = botão oculto.
  whatsapp: '',
  // Perfil do Instagram (URL completa). Vazio = link oculto.
  instagram: '',

  // SUPABASE (banco compartilhado + login do admin).
  // Preencha com os dados do seu projeto (Settings > API).
  // Enquanto estiver vazio, o site roda em MODO DEMONSTRAÇÃO local:
  // as reservas ficam só neste navegador e o admin não tem senha.
  // A anon key pode ficar aqui: quem protege os dados são as regras
  // (RLS) criadas pelo arquivo supabase/schema.sql. NUNCA coloque a
  // service_role key neste arquivo.
  supabase: {
    url: '',       // ex.: 'https://abcdefgh.supabase.co'
    anonKey: ''    // chave "anon public"
  },

  // ATENÇÃO: horários PROVISÓRIOS. Confirme com a barbearia e depois
  // troque horariosConfirmados para true (o aviso no site some).
  horariosConfirmados: false,
  // 0 = domingo ... 6 = sábado. null = fechado.
  horarios: {
    0: null,
    1: null,
    2: ['09:00', '20:00'],
    3: ['09:00', '20:00'],
    4: ['09:00', '20:00'],
    5: ['09:00', '20:00'],
    6: ['08:00', '18:00']
  },
  // Feriados e folgas, formato 'AAAA-MM-DD'
  datasFechadas: [],
  intervaloMinutos: 30,   // de quanto em quanto tempo começa um horário
  diasAbertos: 30,        // até quantos dias à frente dá para agendar

  servicos: [
    { id: 'corte',       nome: 'Corte',                      preco: 40, minutos: 40, desc: 'Tesoura ou máquina, com acabamento na navalha.' },
    { id: 'corte-sobr',  nome: 'Corte e sobrancelha',        preco: 50, minutos: 40, desc: 'Corte completo com sobrancelha alinhada.' },
    { id: 'corte-barba', nome: 'Corte e barba',              preco: 80, minutos: 60, desc: 'Cabelo e barba no mesmo atendimento.' },
    { id: 'barba',       nome: 'Barba com toalha quente',    preco: 40, minutos: 30, desc: 'Toalha quente, desenho e navalha.' },
    { id: 'sobr',        nome: 'Sobrancelha',                preco: 20, minutos: 10, desc: 'Limpeza e desenho rápido.' },
    { id: 'completo',    nome: 'Corte, barba e sobrancelha', preco: 90, minutos: 70, desc: 'O cuidado completo, do topo ao queixo.' }
  ],

  // Troque pelos nomes, funções e fotos reais. Não mude o "id" depois
  // que houver agendamentos salvos.
  profissionais: [
    { id: 'p1', nome: 'Barbeiro 1', funcao: 'Cortes e degradê',  foto: 'assets/images/barbeiro-pente.webp' },
    { id: 'p2', nome: 'Barbeiro 2', funcao: 'Barba e navalha',   foto: 'assets/images/barbeiro-maquina.webp' },
    { id: 'p3', nome: 'Barbeiro 3', funcao: 'Desenhos e estilo', foto: 'assets/images/equipe-atendendo.webp' }
  ],

  // Cole aqui SOMENTE avaliações reais, com autorização. Exemplo:
  // { nome: 'Nome do cliente', nota: 5, texto: 'Texto da avaliação', data: 'março de 2026' }
  avaliacoes: []
};
