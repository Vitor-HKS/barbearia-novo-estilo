/* =========================================================
   DADOS DA BARBEARIA — edite só este arquivo.
   ========================================================= */
window.CONFIG = {
  nome: 'Barbearia Novo Estilo',
  endereco: 'R. São Felicíssimo, 20, Betânia, Belo Horizonte - MG',
  nota: '5.0',
  totalAvaliacoes: 291,

  // Só números com DDI e DDD, ex.: '5531999999999'. Vazio = botão oculto.
  whatsapp: '',
  // Perfil do Instagram (URL completa). Vazio = link oculto.
  instagram: '',
  // URL pública do site depois de hospedar (para SEO e e-mails).
  siteUrl: '',
  // Link do perfil da barbearia no Google (Maps/Avaliações).
  googlePerfil: 'https://www.google.com/maps/search/?api=1&query=Barbearia+Novo+Estilo+R.+S%C3%A3o+Felic%C3%ADssimo+20+Bet%C3%A2nia+Belo+Horizonte',

  // Sinal via Pix para serviços caros (segura o horário e reduz falta).
  // Preencha a chave Pix da barbearia para ativar na tela de agendamento.
  pix: { chave: '', percentual: 30, servicosAcimaDe: 200 },

  // Pacotes vendidos na seção "Pacotes" do site.
  pacotes: [
    { nome: 'Pacote 5 cortes', preco: 170, detalhe: '5 cortes por R$ 34 cada (economia de R$ 30)' },
    { nome: 'Pacote corte + barba', preco: 320, detalhe: '5 atendimentos completos (economia de R$ 80)' },
    { nome: 'Vale-presente', preco: 80, detalhe: 'Um corte + barba para presentear quem você gosta' }
  ],
  // Cartão fidelidade digital: a cada X visitas, a próxima é grátis.
  fidelidade: { visitasParaPremio: 10, premio: 'um corte grátis' },
  // Promoção exibida no topo do site. Vazio = sem faixa.
  promocao: 'Terça do corte: 15% de desconto agendando pelo site',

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
    { id: 'completo',    nome: 'Corte, barba e sobrancelha', preco: 90, minutos: 70, desc: 'O cuidado completo, do topo ao queixo.' },
    { id: 'protese',     nome: 'Aplicação de prótese capilar', preco: 1500, minutos: 150, desc: 'Aplicação completa com acabamento natural. Requer sinal via Pix.' }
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
