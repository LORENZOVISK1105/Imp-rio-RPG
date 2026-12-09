# Motor do eleitor (NPC) — como a eleição é decidida

**Princípio:** nada de popularidade sorteada. O eleitor simulado vota pelo que a **campanha** entregou, e a apuração soma os **votos reais dos jogadores**.

## O que entra
Para cada candidato (nacional e, onde houve ação local, por estado) o motor da campanha entrega três termômetros de 0 a 100:
**conhecimento**, **aprovação** (50 = neutro) e **rejeição** (piso 15). A memória do eleitor escala com a duração da campanha
(`meia-vida = fração da janela`: o nome dura mais, a rejeição gruda, a aprovação esfria mais rápido).
Fatos reais do servidor, economia, governo e pesquisas entram como "momento" (logits), como antes.

## Como o eleitor decide (`lib/engine/eleitor.ts`)
17 faixas ideológicas por estado, num eleitorado **polarizado** (dois polos + centro; a tendência do estado inclina os polos). Em cada faixa:

`utilidade = −1,1·distância(ideologia, teto 0,8) + 0,7·(aprovação−50)/50 − 0,8·(rejeição−15)/85 + ln(reconhecimento) + momento`

Probabilidades por *softmax*; resultado = média das faixas pelo perfil do estado. Depois, **voto útil** (3+ candidatos): quem está atrás cede parte
dos votos ao finalista mais próximo (duas ondas), sem encolher a vantagem do líder.
A geografia **só redistribui** o voto (média nacional ≈ 0): quem decide o país é a campanha.

## O que é aleatório
Só o erro de urna: ≈1 ponto no país e ≈3 pontos num estado (sorteado após o fim da votação). Nada de "onda" ou popularidade por partido/candidato.

## Calibração com eleições reais (TSE)
2º turno presidencial — vencedor: 2002 61,3% · 2006 60,8% · 2010 56,1% · 2014 51,6% · 2018 55,1% · 2022 50,9% (margens de 1,8 a 22,5 pontos; mediana ≈ 11).
1º turno: líder entre 41,6% e 48,4%; o líder do 1º turno venceu todos os 2º turnos desde 2002.
`npm run test:realismo` simula centenas de eleições e exige: campanhas iguais ⇒ disputa parelha; campanha melhor ⇒ vence dentro da faixa real;
campanha pior perde mas não "70 × 30"; quem perde por ~5 pontos ainda leva vários estados; nenhum estado acima do teto real.

## "Por quê?"
`atribuicao()` refaz a eleição nacional sem cada força (posição, imagem, rejeição, conhecimento, fatos) e mede a diferença em pontos percentuais.
Aparece na tela de resultados ao lado de cada candidato.

## Calendário do jogo (`lib/tempo.ts`)
Um mês do jogo dura N **dias reais** (padrão 7; escolhido ao ativar a economia). O site mostra "Mês 3 · dia 4 de 7", o dia vira às 08:00 (Brasília)
e a virada do mês liquida salário, parcelas e juros e mostra o fechamento do mês.

## Governança (hiato entre eleições)
Campo opcional **"Fim da governança"** nas datas do evento. Depois da posse o site entra em *Governança* (página `/governanca`) até essa data;
depois, o admin usa **Novo ciclo eleitoral** (Admin → Datas) que apaga só o que é da eleição anterior e mantém governo, gabinete, economia e perfis.
