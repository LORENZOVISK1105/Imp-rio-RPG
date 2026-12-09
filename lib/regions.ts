import type { UF } from './states';

export type Region = 'N' | 'NE' | 'CO' | 'SE' | 'S';
export const REGION: Record<UF, Region> = {
  AC: 'N', AM: 'N', AP: 'N', PA: 'N', RO: 'N', RR: 'N', TO: 'N',
  AL: 'NE', BA: 'NE', CE: 'NE', MA: 'NE', PB: 'NE', PE: 'NE', PI: 'NE', RN: 'NE', SE: 'NE',
  DF: 'CO', GO: 'CO', MS: 'CO', MT: 'CO', ES: 'SE', MG: 'SE', RJ: 'SE', SP: 'SE', PR: 'S', RS: 'S', SC: 'S',
};
/** Tendência média da região no eixo esquerda(-1)…direita(+1). Hipótese de partida editável: a máquina ainda sorteia
 *  um choque por região e uma variação por estado, então o país nunca repete o mesmo mapa. */
export const REGION_LEAN: Record<Region, number> = { N: 0.1, NE: -0.55, CO: 0.45, SE: 0.1, S: 0.4 }; // média nacional ≈ 0 (ponderada pelo eleitorado): a geografia só REDISTRIBUI o voto, quem decide o país é a campanha
export const REGIONS = Object.keys(REGION_LEAN) as Region[];
