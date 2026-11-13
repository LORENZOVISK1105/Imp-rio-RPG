export type UF = 'AC'|'AL'|'AM'|'AP'|'BA'|'CE'|'DF'|'ES'|'GO'|'MA'|'MG'|'MS'|'MT'|'PA'|'PB'|'PE'|'PI'|'PR'|'RJ'|'RN'|'RO'|'RR'|'RS'|'SC'|'SE'|'SP'|'TO';

export interface StateMeta {
  name: string;
  /** Eleitorado em milhões (aprox.). Só o PESO relativo importa: o motor reescala para o total configurado. */
  electorate: number;
  perfil: string;
  /** Preencha livremente (IBGE ou números do seu RP). Se faltar, o card mostra "—". */
  pib?: string;
  desemprego?: string;
}

export const STATES: Record<UF, StateMeta> = {
  AC: { name: 'Acre', electorate: 0.58, perfil: 'Fronteira amazônica; economia pequena, forte presença do setor público.' },
  AL: { name: 'Alagoas', electorate: 2.3, perfil: 'Açúcar e serviços; desafios sociais históricos.' },
  AM: { name: 'Amazonas', electorate: 2.7, perfil: 'Polo industrial da Zona Franca; interior de difícil acesso.' },
  AP: { name: 'Amapá', electorate: 0.55, perfil: 'Fronteira norte; mineração e setor público.' },
  BA: { name: 'Bahia', electorate: 11.4, perfil: 'Maior colégio do Nordeste; peso decisivo na reta final.' },
  CE: { name: 'Ceará', electorate: 6.8, perfil: 'Turismo, serviços e indústria leve; forte base urbana.' },
  DF: { name: 'Distrito Federal', electorate: 2.2, perfil: 'Capital federal; renda alta e funcionalismo público.' },
  ES: { name: 'Espírito Santo', electorate: 2.9, perfil: 'Portos, petróleo e mineração.' },
  GO: { name: 'Goiás', electorate: 5.0, perfil: 'Agro e serviços em crescimento acelerado.' },
  MA: { name: 'Maranhão', electorate: 4.9, perfil: 'Mineração, logística e agro; renda per capita baixa.' },
  MG: { name: 'Minas Gerais', electorate: 16.2, perfil: 'Segundo maior colégio; costuma acompanhar a média nacional.' },
  MS: { name: 'Mato Grosso do Sul', electorate: 2.0, perfil: 'Agropecuária de exportação.' },
  MT: { name: 'Mato Grosso', electorate: 2.6, perfil: 'Fronteira agrícola; soja e pecuária.' },
  PA: { name: 'Pará', electorate: 5.9, perfil: 'Mineração, agro e floresta; interior extenso.' },
  PB: { name: 'Paraíba', electorate: 3.1, perfil: 'Serviços e polos de tecnologia; interior semiárido.' },
  PE: { name: 'Pernambuco', electorate: 6.9, perfil: 'Polos industriais e portuários; tradição política regional.' },
  PI: { name: 'Piauí', electorate: 2.4, perfil: 'Economia pequena; peso do setor público.' },
  PR: { name: 'Paraná', electorate: 8.4, perfil: 'Agro e indústria; eleitorado dividido entre interior e capital.' },
  RJ: { name: 'Rio de Janeiro', electorate: 12.9, perfil: 'Serviços, petróleo e turismo; voto urbano e volátil.' },
  RN: { name: 'Rio Grande do Norte', electorate: 2.5, perfil: 'Turismo, petróleo e sal.' },
  RO: { name: 'Rondônia', electorate: 1.2, perfil: 'Fronteira agrícola da Amazônia.' },
  RR: { name: 'Roraima', electorate: 0.4, perfil: 'Menor eleitorado; fronteira norte.' },
  RS: { name: 'Rio Grande do Sul', electorate: 8.5, perfil: 'Agro e indústria; eleitorado muito disputado.' },
  SC: { name: 'Santa Catarina', electorate: 5.3, perfil: 'Indústria diversificada e exportação; renda alta.' },
  SE: { name: 'Sergipe', electorate: 1.6, perfil: 'Menor estado; petróleo e serviços.' },
  SP: { name: 'São Paulo', electorate: 34.6, perfil: 'Maior colégio eleitoral; define o ritmo da apuração.' },
  TO: { name: 'Tocantins', electorate: 1.1, perfil: 'Agro e fronteira recente.' },
};
export const UFS = Object.keys(STATES) as UF[];
