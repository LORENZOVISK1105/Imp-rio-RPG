// Menu no padrão do Legado (mesmas classes e ícones do sprite), com as áreas deste site.
export interface NavPage { to: string; label: string }
export interface NavItem { to: string; label: string; marca?: boolean; selo?: string; use?: string; img?: string; badge?: string; legapp?: boolean; paginas?: NavPage[] }
export const NAV_TOP: NavItem[] = [
  { to: '/eleicoes', label: 'Resumo', use: 'i-grade' },
  { to: '/apuracao', label: 'Resultados', use: 'i-grafico', badge: 'AO VIVO' },
  { to: '/urna', label: 'Votar', use: 'i-urna', marca: true, selo: 'selo--imprensa' },
  { to: '/gabinete', label: 'Gabinete', use: 'i-predio', marca: true, selo: 'selo--legapp' },
  { to: '/governar', label: 'Governar', use: 'i-engrenagem' },
  { to: '/debate', label: 'Debate', use: 'i-engrenagem' },
];
export const NAV_GROUPS: { titulo: string; items: NavItem[] }[] = [
  { titulo: 'Você', items: [{ to: '/perfil', label: 'Meu perfil', use: 'i-pessoa' }, { to: '/candidatura', label: 'Minha candidatura', use: 'i-estrela' }] },
  { titulo: 'Eleições', items: [
    { to: '/eleicoes/candidatos', label: 'Candidatos', use: 'i-pessoas' },
    { to: '/campanha', label: 'Campanha', use: 'i-megafone' },
    { to: '/eleicoes/pesquisas', label: 'Pesquisas', use: 'i-grafico' },
    { to: '/urna', label: 'Urna de votação', use: 'i-urna' },
    { to: '/apuracao', label: 'Resultados', use: 'i-grafico' },
  ] },
  { titulo: 'Economia', items: [
    { to: '/eco', label: 'Carteira', use: 'i-carteira' }, { to: '/eco/banco', label: 'Banco', use: 'i-moeda' }, { to: '/eco/bolsa', label: 'Bolsa', use: 'i-grafico' }, { to: '/eco/bens', label: 'Bens e moradia', use: 'i-casa-chave' },
    { to: '/eco/trabalho', label: 'Trabalho e negócios', use: 'i-engrenagem' }, { to: '/eco/submundo', label: 'Submundo', use: 'i-cadeado' }, { to: '/eco/mercado', label: 'Mercado e ranking', use: 'i-trofeu' },
  ] },
  { titulo: 'Governo', items: [{ to: '/governar', label: 'Governar', use: 'i-engrenagem' }, { to: '/debate', label: 'Debate', use: 'i-engrenagem' }, { to: '/gabinete', label: 'Gabinete', use: 'i-predio' }, { to: '/diario', label: 'Diário Oficial', use: 'i-documento' }] },
  { titulo: 'Temporada', items: [{ to: '/temporada/calendario', label: 'Calendário', use: 'i-calendario' }] },
];
export const NAV_RODAPE: NavItem[] = [{ to: '/perfil', label: 'Sua conta', use: 'i-engrenagem' }];
export const BUSCA: { to: string; use: string | null; label: string; hint: string; busca: string }[] = [
  { to: '/debate', use: 'i-engrenagem', label: 'Debate', hint: 'Palco 3D', busca: 'debate palco microfone plateia pergunta candidatos ao vivo' },
  { to: '/governar', use: 'i-engrenagem', label: 'Governar', hint: 'Governo', busca: 'governar governo situacoes crise orcamento movimentos protesto aprovacao' },
  { to: '/eleicoes', use: 'i-grade', label: 'Resumo', hint: 'Eleições', busca: 'resumo inicio eleicao' },
  { to: '/eleicoes/candidatos', use: 'i-pessoas', label: 'Candidatos', hint: 'Eleições', busca: 'candidatos lista' },
  { to: '/candidatura', use: 'i-estrela', label: 'Minha candidatura', hint: 'Você', busca: 'registrar candidatura candidato' },
  { to: '/campanha', use: 'i-megafone', label: 'Campanha', hint: 'Eleições', busca: 'campanha propostas qg acoes' },
  { to: '/eleicoes/pesquisas', use: 'i-grafico', label: 'Pesquisas', hint: 'Eleições', busca: 'pesquisas entrevista aprovacao intencao' },
  { to: '/urna', use: 'i-urna', label: 'Urna de votação', hint: 'Eleições', busca: 'votar urna cedula' },
  { to: '/apuracao', use: 'i-grafico', label: 'Resultados', hint: 'Eleições', busca: 'apuracao resultados ao vivo' },
  { to: '/eco', use: 'i-carteira', label: 'Carteira', hint: 'Economia', busca: 'carteira dinheiro saldo extrato patrimonio' },
  { to: '/eco/banco', use: 'i-moeda', label: 'Banco', hint: 'Economia', busca: 'banco pix emprestimo cartao saque poupanca cdb' },
  { to: '/eco/bolsa', use: 'i-grafico', label: 'Bolsa de valores', hint: 'Economia', busca: 'bolsa acoes investimentos' },
  { to: '/eco/bens', use: 'i-casa', label: 'Bens e moradia', hint: 'Economia', busca: 'casa carro imovel comprar moradia garagem' },
  { to: '/eco/trabalho', use: 'i-engrenagem', label: 'Trabalho e negócios', hint: 'Economia', busca: 'trabalhar emprego empresa negocio turno' },
  { to: '/eco/submundo', use: 'i-cadeado', label: 'Submundo', hint: 'Economia', busca: 'caixa 2 propina lavagem dinheiro sujo' },
  { to: '/eco/mercado', use: 'i-trofeu', label: 'Mercado e ranking', hint: 'Economia', busca: 'ranking ricos pib selic inflacao indicadores' },
  { to: '/gabinete', use: 'i-predio', label: 'Gabinete', hint: 'Governo', busca: 'gabinete presidencial decreto lei' },
  { to: '/diario', use: 'i-documento', label: 'Diário Oficial', hint: 'Governo', busca: 'diario oficial decretos leis' },
  { to: '/temporada/calendario', use: 'i-calendario', label: 'Calendário', hint: 'Temporada', busca: 'calendario datas' },
  { to: '/perfil', use: 'i-pessoa', label: 'Meu perfil', hint: 'Você', busca: 'perfil foto conta' },
];
export const BLUE_PATH = '', BLUE_CIRCLE = { cx: 0, cy: 0, r: 0 };
