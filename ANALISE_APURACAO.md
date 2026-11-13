# Análise do motor de apuração (V18 fase 11) e o que foi feito

## Copiado SEM mudar (mesma lógica, mesmos arquivos)
- `lib/engine/` (math, prng, shares, ApurationEngine): determinismo por semente, mistura **20% jogadores reais + 80% eleitorado simulado**, votos escalados para o eleitorado de 156 milhões (comparecimento-base 79%), distribuição por estado pelo peso populacional, brancos e nulos (reais influenciam com teto de 12% do peso), limites de realismo (ninguém ganha com 80–90%), desfecho **matemático antecipado** (eleito / 2º turno), Governador, Senado (1 ou 2 vagas) e **Deputado Federal** (`lib/deputado/`), 2º turno com transferência de votos dos eliminados (`lib/runoff.ts`), momento/opinião por fatos (`lib/analyzer.ts`, `lib/opinion.ts`), partidos e blocos (`lib/parties.ts`), regiões e estados.
- Telas: Resultados no layout do Legado (placar, ranking, brancos/nulos, "por que", gráfico "Ao longo da apuração", Deputado, banners de ELEITO/2º turno), modo transmissão, casca/menus/CSS do Legado (`components/legado`, `public/legado`).
- Histórico do gráfico e trava do desfecho (`lib/apuracaoHistory.ts`, mesma lógica).

## Removido
Mapa do Brasil e dos municípios (no lugar, quadro "Por estado"), Blue, Imprensa, pesquisas, debate, Aura, partidos/DRAP, motor econômico do Legado, Hall da Fama, urna eletrônica.

## Mudado para o estilo EUA (só tempo e cédula)
- **Sem hora de fim**: o admin marca só o início. O fim é sorteado pela semente (8–18 h) e é igual em todo navegador (`countDurationMs`).
- **Curva mais lenta** (`KNOTS`): ~6% dos precincts com 10% do tempo, ~45% com 30%, ~69% com 50%, ~88% com 70%, ~98,5% com 90%; cauda longa, 100% só com o último precinct. Total: 176.000 precincts.
- **Pausas** mais frequentes e mais longas (2–30 min): scanner travado, recontagem, conferência manual.
- **Voto antecipado/por correio contado primeiro**: um viés sorteado por eleição (`mail`) faz um lado abrir na frente e a contagem "virar" depois, como a miragem dos EUA.
- Cédula de papel no lugar da urna: branco = sem marca; nulo = marca dupla.

## Novo
Perfil, login (Google e e-mail, cadastro e verificação), candidaturas + motor de confirmação, calendário editável, urna de cédula, Gabinete + Diário Oficial, Painel Admin.
