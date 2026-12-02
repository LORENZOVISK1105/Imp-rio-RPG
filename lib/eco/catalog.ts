/** CATÁLOGO: bancos, imóveis, carros, ações (os 12 papéis do Legado), trabalhos, negócios e crimes. */
export const CUSTO_VERBA = 10_000; // 1 ponto de verba da campanha = R$ 10 mil
export const SALARIO: Record<string, number> = { presidente: 92_732, governador: 70_924, senador: 92_732, deputado: 92_732 };
export const FUNDO: Record<string, number> = { presidente: 4_000_000, governador: 1_500_000, senador: 1_000_000, deputado: 400_000 };
export const IR_FAIXAS: [number, number][] = [[3807.96, 0], [5653.3, 0.075], [7502.1, 0.15], [9329.36, 0.225], [Infinity, 0.275]];
export const incomeTax = (bruto: number) => { let t = 0, ant = 0; for (const [lim, a] of IR_FAIXAS) { if (bruto > ant) t += (Math.min(bruto, lim) - ant) * a; ant = lim; } return Math.round(t * 100) / 100; };

export interface Banco { id: string; nome: string; classe: string; saque: number; pix: number; spread: number; anuidade: number; minPat: number; nota: string }
export const BANCOS: Banco[] = [
  { id: 'bb', nome: 'Banco do Brasil', classe: 'bb', saque: 0, pix: 0, spread: 1.0, anuidade: 0, minPat: 0, nota: 'Tradicional e sem tarifas básicas.' },
  { id: 'caixa', nome: 'Caixa', classe: 'caixa', saque: 0, pix: 0, spread: 0.9, anuidade: 0, minPat: 0, nota: 'Juros menores no financiamento da casa.' },
  { id: 'itau', nome: 'Itaú', classe: 'itau', saque: 2, pix: 0, spread: 1.05, anuidade: 0, minPat: 0, nota: 'Cartão com limite maior.' },
  { id: 'twopay', nome: 'TwoPay', classe: 'twopay', saque: 5, pix: 0, spread: 1.25, anuidade: 0, minPat: 0, nota: 'Digital, rápido… e cobra caro no empréstimo.' },
  { id: 'frizera', nome: 'Frizera', classe: 'frizera', saque: 0, pix: 0, spread: 1.0, anuidade: 0, minPat: 0, nota: 'O banco dos empreendedores.' },
  { id: 'maxima', nome: 'Máxima', classe: 'maxima', saque: 0, pix: 0, spread: 0.8, anuidade: 0, minPat: 500_000, nota: 'Para quem já tem patrimônio: spread baixo.' },
  { id: 'premium', nome: 'Premium', classe: 'premium', saque: 0, pix: 0, spread: 0.7, anuidade: 0, minPat: 3_000_000, nota: 'Private banking: as melhores taxas.' },
];
export const BANCO: Record<string, Banco> = Object.fromEntries(BANCOS.map((b) => [b.id, b]));

export interface Cidade { id: string; nome: string; uf: string; mult: number }
export const CIDADES: Cidade[] = [
  { id: 'sp', nome: 'São Paulo', uf: 'SP', mult: 1.4 }, { id: 'rj', nome: 'Rio de Janeiro', uf: 'RJ', mult: 1.3 }, { id: 'bsb', nome: 'Brasília', uf: 'DF', mult: 1.25 }, { id: 'cwb', nome: 'Curitiba', uf: 'PR', mult: 1.0 },
  { id: 'bh', nome: 'Belo Horizonte', uf: 'MG', mult: 1.0 }, { id: 'poa', nome: 'Porto Alegre', uf: 'RS', mult: 0.95 }, { id: 'ssa', nome: 'Salvador', uf: 'BA', mult: 0.85 }, { id: 'rec', nome: 'Recife', uf: 'PE', mult: 0.85 },
];
export const CIDADE: Record<string, Cidade> = Object.fromEntries(CIDADES.map((c) => [c.id, c]));
export interface Modelo { id: string; tipo: 'casa' | 'carro' | 'luxo'; nome: string; preco: number; img: string; deprec: number /* %/mês, só carro e luxo */; local?: boolean; nota: string }
export const IMOVEIS: Modelo[] = [
  { id: 'quitinete', tipo: 'casa', nome: 'Quitinete', preco: 180_000, img: 'quitinete', deprec: 0, local: true, nota: 'O primeiro passo para sair do aluguel.' },
  { id: 'apartamento_compacto', tipo: 'casa', nome: 'Apartamento compacto', preco: 320_000, img: 'apartamento_compacto', deprec: 0, local: true, nota: 'Perto de tudo.' },
  { id: 'apartamento', tipo: 'casa', nome: 'Apartamento', preco: 650_000, img: 'apartamento', deprec: 0, local: true, nota: 'Três quartos e varanda.' },
  { id: 'casa', tipo: 'casa', nome: 'Casa', preco: 900_000, img: 'casa', deprec: 0, local: true, nota: 'Quintal e garagem.' },
  { id: 'casa_de_alto_padrao', tipo: 'casa', nome: 'Casa de alto padrão', preco: 4_500_000, img: 'casa_de_alto_padrao', deprec: 0, local: true, nota: 'Piscina, segurança e vista.' },
  { id: 'cobertura', tipo: 'casa', nome: 'Cobertura', preco: 7_000_000, img: 'cobertura', deprec: 0, local: true, nota: 'O topo da cidade.' },
];
export const CARROS: Modelo[] = [
  { id: 'sedan', tipo: 'carro', nome: 'Sedã executivo', preco: 140_000, img: 'sedan', deprec: 1, nota: 'Discreto e confortável.' },
  { id: 'picape', tipo: 'carro', nome: 'Picape', preco: 190_000, img: 'picape', deprec: 0.9, nota: 'Para o interior e para o trabalho.' },
  { id: 'suv', tipo: 'carro', nome: 'SUV', preco: 260_000, img: 'suv', deprec: 1, nota: 'Espaço e presença.' },
  { id: 'suv_blindado', tipo: 'carro', nome: 'SUV blindado', preco: 780_000, img: 'suv_blindado', deprec: 1.1, nota: 'Para quem precisa de segurança.' },
  { id: 'lancha', tipo: 'carro', nome: 'Lancha', preco: 950_000, img: 'lancha', deprec: 0.6, nota: 'Fim de semana em alto-mar.' },
];
export const LUXO: Modelo[] = [
  { id: 'celular', tipo: 'luxo', nome: 'Celular', preco: 5_000, img: 'celular', deprec: 2.5, nota: 'O último modelo.' }, { id: 'notebook', tipo: 'luxo', nome: 'Notebook', preco: 9_000, img: 'notebook', deprec: 2.2, nota: 'Trabalha em qualquer lugar.' },
  { id: 'smart_tv', tipo: 'luxo', nome: 'Smart TV', preco: 4_000, img: 'smart_tv', deprec: 1.8, nota: 'Para a maratona.' }, { id: 'relogio_de_luxo', tipo: 'luxo', nome: 'Relógio de luxo', preco: 45_000, img: 'relogio_de_luxo', deprec: 0.2, nota: 'Mantém o valor.' },
  { id: 'quadro', tipo: 'luxo', nome: 'Quadro', preco: 60_000, img: 'quadro', deprec: -0.3, nota: 'Valoriza com o tempo.' },
];
export const MODELO: Record<string, Modelo> = Object.fromEntries([...IMOVEIS, ...CARROS, ...LUXO].map((m) => [m.id, m]));

export interface Acao { id: string; nome: string; setor: string; preco0: number; beta: number; sigma: number; dy: number }
export const ACOES: Acao[] = [
  { id: 'ALVR3', nome: 'Alvorada Energia', setor: 'Energia', preco0: 28, beta: 0.7, sigma: 0.06, dy: 6 }, { id: 'BCPL4', nome: 'Banco Capital', setor: 'Bancos', preco0: 22, beta: 1.2, sigma: 0.08, dy: 7 },
  { id: 'BLRT3', nome: 'Belaterra Agro', setor: 'Agro', preco0: 17, beta: 0.9, sigma: 0.09, dy: 3 }, { id: 'BSER3', nome: 'Brasil Serviços', setor: 'Serviços', preco0: 12, beta: 1.0, sigma: 0.07, dy: 4 },
  { id: 'CAMP3', nome: 'Campos Alimentos', setor: 'Consumo', preco0: 34, beta: 0.6, sigma: 0.05, dy: 5 }, { id: 'FORJ4', nome: 'Forja Siderúrgica', setor: 'Indústria', preco0: 9, beta: 1.5, sigma: 0.12, dy: 2 },
  { id: 'LREC3', nome: 'Lar & Construção', setor: 'Construção', preco0: 14, beta: 1.6, sigma: 0.13, dy: 1 }, { id: 'MIDI3', nome: 'Mídia Nacional', setor: 'Mídia', preco0: 8, beta: 1.1, sigma: 0.1, dy: 2 },
  { id: 'PMPA3', nome: 'Pampa Telecom', setor: 'Telecom', preco0: 41, beta: 0.5, sigma: 0.045, dy: 8 }, { id: 'RSUL3', nome: 'Rota Sul Logística', setor: 'Logística', preco0: 19, beta: 1.3, sigma: 0.09, dy: 3 },
  { id: 'VARE3', nome: 'Varejo Express', setor: 'Varejo', preco0: 6, beta: 1.4, sigma: 0.14, dy: 1 }, { id: 'VRDA3', nome: 'Verde Saneamento', setor: 'Saneamento', preco0: 52, beta: 0.4, sigma: 0.04, dy: 9 },
];
export const ACAO: Record<string, Acao> = Object.fromEntries(ACOES.map((a) => [a.id, a]));

export interface Job { id: string; nome: string; icone: string; base: number; cd: number /* s */; nivel: number; nota: string }
export const JOBS: Job[] = [
  { id: 'entrega', nome: 'Entregador', icone: '🛵', base: 120, cd: 40, nivel: 0, nota: 'Desvie do trânsito e entregue os pacotes.' }, { id: 'caixa', nome: 'Operador de caixa', icone: '🛒', base: 150, cd: 50, nivel: 0, nota: 'Passe as compras e dê o troco certo.' },
  { id: 'app', nome: 'Motorista de app', icone: '🚗', base: 220, cd: 60, nivel: 1, nota: 'Ache a rota mais rápida no trânsito.' }, { id: 'limpeza', nome: 'Lavador de alta pressão', icone: '🧽', base: 260, cd: 70, nivel: 1, nota: 'Limpe tudo com a hidrolavadora.' },
  { id: 'cozinha', nome: 'Cozinheiro', icone: '🍳', base: 330, cd: 80, nivel: 2, nota: 'Vários pratos no fogo: tire cada um no ponto.' }, { id: 'agro', nome: 'Colheita', icone: '🌾', base: 380, cd: 90, nivel: 2, nota: 'Colha só o que está maduro, antes de passar do ponto.' },
  { id: 'mecanico', nome: 'Mecânico', icone: '🔧', base: 440, cd: 100, nivel: 3, nota: 'Descubra o defeito pelos sintomas.' }, { id: 'freela', nome: 'Freelancer (dev)', icone: '💻', base: 560, cd: 120, nivel: 4, nota: 'Ache o bug no código antes do prazo.' },
  { id: 'eletricista', nome: 'Eletricista', icone: '⚡', base: 700, cd: 150, nivel: 5, nota: 'Ligue os fios nas cores certas.' }, { id: 'enfermagem', nome: 'Enfermeiro(a)', icone: '🩺', base: 900, cd: 180, nivel: 6, nota: 'Triagem: atenda primeiro o mais grave.' },
  { id: 'consultoria', nome: 'Consultor de dados', icone: '📊', base: 1_400, cd: 240, nivel: 7, nota: 'Leia a planilha e responda certo.' }, { id: 'fiscal', nome: 'Fiscal de fronteira', icone: '🛂', base: 2_000, cd: 360, nivel: 9, nota: 'Confira os documentos: aprove ou barre.' },
  { id: 'palestra', nome: 'Palestrante', icone: '🎤', base: 3_500, cd: 600, nivel: 11, nota: 'Escreva a abertura e conquiste o auditório.' },
];
export const JOB: Record<string, Job> = Object.fromEntries(JOBS.map((j) => [j.id, j]));

export interface Setor { id: string; nome: string; icone: string; capital: number; margem: number; vol: number; pibSens: number; nota: string }
export const SETORES: Setor[] = [
  { id: 'padaria', nome: 'Padaria', icone: '🥖', capital: 80_000, margem: 0.06, vol: 0.04, pibSens: 0.8, nota: 'Estável: todo mundo come pão.' }, { id: 'restaurante', nome: 'Restaurante', icone: '🍽️', capital: 150_000, margem: 0.07, vol: 0.06, pibSens: 1.2, nota: 'Vai bem quando a economia cresce.' },
  { id: 'tech', nome: 'Startup de tecnologia', icone: '🧪', capital: 300_000, margem: 0.1, vol: 0.14, pibSens: 1.0, nota: 'Alto risco, alto retorno.' }, { id: 'agro', nome: 'Fazenda', icone: '🌾', capital: 500_000, margem: 0.05, vol: 0.08, pibSens: 0.6, nota: 'Depende do clima e do câmbio.' },
  { id: 'construtora', nome: 'Construtora', icone: '🏗️', capital: 1_200_000, margem: 0.08, vol: 0.1, pibSens: 1.8, nota: 'Adora juros baixos.' },
];
export const SETOR: Record<string, Setor> = Object.fromEntries(SETORES.map((s) => [s.id, s]));

export interface Crime { id: string; nome: string; icone: string; min: number; max: number; chance: number; vaza: number; nota: string }
export const CRIMES: Crime[] = [
  { id: 'caixa2', nome: 'Caixa 2', icone: '🧾', min: 30_000, max: 200_000, chance: 0.88, vaza: 0.04, nota: 'Doação por fora, sem recibo.' }, { id: 'propina', nome: 'Propina', icone: '✉️', min: 80_000, max: 400_000, chance: 0.8, vaza: 0.07, nota: 'Um envelope em troca de um favor.' },
  { id: 'contrabando', nome: 'Contrabando', icone: '📦', min: 50_000, max: 300_000, chance: 0.75, vaza: 0.09, nota: 'Mercadoria que não passa na alfândega.' }, { id: 'desvio', nome: 'Desvio de verba', icone: '🕳️', min: 300_000, max: 2_000_000, chance: 0.65, vaza: 0.12, nota: 'Só quem tem cargo consegue. O risco é enorme.' },
];
export const CRIME: Record<string, Crime> = Object.fromEntries(CRIMES.map((c) => [c.id, c]));
export const PRISAO_MS = 40 * 60_000;

/** TETOS de segurança da economia: nenhum campo digitável (admin ou jogador) aceita infinito, NaN ou valores absurdos */
export const MAX_START_CASH = 1_000_000, DEFAULT_START_CASH = 20_000, MAX_VALOR_ACAO = 1_000_000_000;
export const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
export const clampStartCash = (n: unknown): number => (finite(n) ? Math.min(MAX_START_CASH, Math.max(0, Math.round(n))) : DEFAULT_START_CASH);
