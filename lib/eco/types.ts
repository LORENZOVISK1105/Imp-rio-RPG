/** ECONOMIA DO RP — tipos. Tudo em R$. O estado de cada jogador é UM documento (eco/p/{uid}), atualizado de forma atômica; o mundo (indicadores, bolsa) é DETERMINÍSTICO. */
export interface EcoCfg { enabled: true; startAt: number; seed: string; /** duração de um "mês" do jogo, em ms (salários, parcelas e juros rodam por mês) */ monthMs: number; /** a bolsa muda a cada tick */ tickMs: number; startCash: number; createdAt: number; /** ano e mês de calendário do mês 1 do jogo (só rótulo) */ anoInicial?: number; mesInicial?: number }
export interface Shock { id: string; month: number; key: 'selic' | 'inflacao' | 'pib' | 'desemprego' | 'cambio'; delta: number; note: string }
export interface Ind { selic: number; inflacao: number; pib: number; desemprego: number; cambio: number; minimo: number; ibov: number }

export type Where = 'conta' | 'esp' | 'camp' | 'cartao' | 'sujo' | 'poup' | 'invest';
export interface Entry { at: number; kind: string; amount: number; where: Where; memo: string }
export interface News { at: number; uid: string; kind: 'pix' | 'salario' | 'preso' | 'vazou' | 'empresa' | 'compra' | 'divida' | 'fundo' | 'lavagem' | 'crime'; text: string; /** 0–1: o quanto abala a imagem de um candidato */ scandal?: number }

export interface Loan { id: string; tipo: 'pessoal' | 'financiamento'; principal: number; saldo: number; taxa: number; n: number; restantes: number; parcela: number; mes: number; bem?: string }
export interface Cdb { id: string; valor: number; mes: number; venc: number }
export interface Bem { id: string; tipo: 'casa' | 'carro' | 'luxo'; cat: string; nome: string; compra: number; mes: number; cidade?: string; uf?: string; alugada?: boolean }
export interface Empresa { setor: string; nome: string; capital: number; caixa: number; nivel: number; mes: number }
export interface Segredo { id: string; kind: string; valor: number; mes: number }
export interface Cargo { kind: 'presidente' | 'governador' | 'senador' | 'deputado'; uf?: string; mes: number }
export interface Moradia { tipo: 'republica' | 'aluguel' | 'propria'; bem?: string; aluguel?: number }

export interface P {
  v: 1; seq: number; at: number; mes: number; name: string; banco: string;
  esp: number; conta: number; poup: number; camp: number; sujo: number;
  cartao: { limite: number; gasto: number; fatura: number } | null;
  loans: Loan[]; cdb: Cdb[]; bens: Bem[]; acoes: Record<string, { qtd: number; pm: number }>; empresa: Empresa | null;
  segredos: Segredo[]; presoAte: number; moradia: Moradia; cargo: Cargo | null; fundo: boolean;
  atraso: number; /** mês da última portabilidade de banco */ trocaBancoMes?: number; score: number; xp: number; trab: Record<string, number>; saque: { dia: number; total: number };
}
export interface Ctx { cfg: EcoCfg; now: number; w: WorldView; uid: string }
export interface WorldView { month: number; tick: number; ind: Ind; ind_at: (m: number) => Ind; imob_at: (m: number) => number; price: (id: string, tick?: number) => number; history: (id: string, n: number, step?: number) => number[] }

export type Act =
  | { t: 'abrirConta'; banco: string } | { t: 'sacar'; valor: number } | { t: 'depositar'; valor: number } | { t: 'pixOut'; valor: number; memo?: string }
  | { t: 'poupar'; valor: number } | { t: 'resgatarPoup'; valor: number } | { t: 'cdbAplicar'; valor: number; meses: number } | { t: 'cdbResgatar'; id: string }
  | { t: 'trocarBanco'; banco: string } | { t: 'renegociar'; valor: number } | { t: 'emprestimo'; valor: number; n: number } | { t: 'quitar'; id: string }
  | { t: 'cartaoPedir' } | { t: 'pagarFatura'; valor: number }
  | { t: 'acaoComprar'; ticker: string; qtd: number } | { t: 'acaoVender'; ticker: string; qtd: number }
  | { t: 'bemComprar'; cat: string; cidade?: string; forma: 'vista' | 'financiado' | 'cartao' } | { t: 'bemVender'; id: string } | { t: 'morar'; tipo: Moradia['tipo']; bem?: string; cat?: string } | { t: 'alugar'; id: string; sim: boolean }
  | { t: 'empresaAbrir'; setor: string; nome: string } | { t: 'empresaAportar'; valor: number } | { t: 'empresaRetirar'; valor: number } | { t: 'empresaFechar' }
  | { t: 'trabalhar'; job: string; score: number }
  | { t: 'operacao'; resp: import('./mesa').Respostas }
  | { t: 'fundo'; valor: number } | { t: 'posse'; cargo: Cargo } | { t: 'pixIn'; valor: number; memo: string; camp?: boolean } | { t: 'campTransf'; valor: number } | { t: 'campPagar'; valor: number; memo: string } | { t: 'campReceber'; valor: number; memo: string }
  | { t: 'crime'; kind: string } | { t: 'lavar'; via: 'empresa' | 'laranja'; valor: number }
  | { t: 'admin'; valor: number; memo: string } | { t: 'soltar' };
export interface Result { p: P; entries: Entry[]; news: News[]; error?: string; out?: Record<string, unknown> }
