# Eleição · Voto impresso

Site temporário (Next.js 14 + Firebase) com o **motor de apuração do V18** (sem o mapa) e três coisas novas: **registro de candidatos com motor de confirmação**, **urna de cédula de papel (estilo EUA)** e **Gabinete presidencial** com Discord e WhatsApp. Leia também `ANALISE_APURACAO.md` (o que foi copiado, o que mudou).

## Novidades da v2
- **Cargos da temporada** (*Admin → Cronograma*): você marca quais cargos disputam (só presidente, tudo, etc.) e clica **Iniciar temporada**. Daí os cargos ficam **travados** (só reiniciando o evento muda). Antes disso tudo é rascunho, que os jogadores não veem. A cédula, o registro e a apuração só têm os cargos escolhidos.
- **Domicílio eleitoral = estado do perfil** (uma fonte só; some a divergência SP × RS). Dá para trocar no perfil até depositar a cédula.
- **Urna nova**: cédula em folhas que viram (um cargo por folha), X desenhado à mão com o mouse/dedo, revisão animada, dobra e envelope de sigilo, scanner que puxa o papel (recusa marca dupla, segura disputa em branco), urna, e animação final com o seu `confirma-urna.mp3`. **Trava**: depois de depositar, a conta não abre mais a urna (banco, trava local e checagem antes de gravar).
- **WhatsApp e Discord estruturados** como nos prints: seções numeradas, tópicos "rótulo — texto", nota "Tradução:", tabela-resumo em bloco monoespaçado, conclusão e fecho (*Gabinete → ✨ Modelo estruturado*).
- **Anúncios gerais** (*Admin → Anúncios*): mesmo formato do print do Legado (menção, barra colorida, banner em cima, título, corpo, divisória, bloco, botões, rodapé). O banner pode ser **gerado pelo site** (`/api/anuncio-banner`) ou um link de imagem. Botões: links no texto (sempre funciona) ou botões do Discord (só webhook de aplicativo; se o Discord recusar, o site reenvia como links).
- **Campanha interativa** (`/campanha`): 16 ações (comício, entrevista, debate, ataque, nota de esclarecimento, jantar…) com energia, verba, tempo de espera e risco. Resultado sorteado de forma determinística (não dá para re-rolar). Conhecimento, aprovação e rejeição de cada candidato; o **motor** soma tudo (com memória que se apaga) e usa no voto simulado.
- **Banners ao vivo** (*Admin → Banners ao vivo*): o bloco **Apuração ao vivo** puxa a apuração real (nome do local, % dos precincts apurados, os primeiros colocados com foto, votos e %, na cor do partido) e o **Disparo rápido** sobe a faixa de qualquer estado em um clique (“vamos ver São Paulo”). O som é o da urna (`public/sounds/confirma-urna.mp3`): toca **1 vez ao subir e 1 vez ao descer**. Faixa no rodapé (até 25% da tela no computador, 35% no celular) com texto, etiqueta, candidato+% e placar. Você escolhe a tecla de subir e a de descer; sobe com animação e toca o áudio (vinheta padrão ou um .mp3). Pode transmitir para a tela de todos.
- **Pesquisas** (*Admin → Pesquisas* e `/eleicoes/pesquisas`): o admin abre o questionário (intenção de voto 1º/2º turno ou aprovação do governo); os eleitores fazem uma **entrevista** com prancheta, cartão de pesquisa e carimbo de rejeição. Quando fecha, o admin gera o resultado (reais + eleitorado fictício opcional, pelo `buildPoll` do V18) e publica no mesmo painel do V18/Legado. Pesquisas publicadas e a aprovação do governo entram no motor (efeito bandwagon e humor do país).

## Economia do RP (v3)
Ative em **Admin → Economia** (escolha a duração do “mês” do jogo — 24 h por padrão —, o ritmo da bolsa e o dinheiro inicial). Aparece o menu **Economia** para todos.
- **Carteira**: patrimônio líquido animado, composição, cartão de banco no estilo do Legado, extrato, notícias. **Banco**: Pix (com caixa de entrada e doação de campanha), caixa eletrônico com limite diário, empréstimo (taxa pela Selic, score e banco), cartão de crédito 3D com fatura e rotativo, poupança e CDB. **Bolsa**: os 12 papéis do Legado (ALVR3, BCPL4…), preço que se mexe a cada tick, gráfico, compra/venda com corretagem e IR, dividendos. **Bens**: casas por cidade (à vista, financiada ou no cartão), garagem e lojas; morar, alugar, vender. **Trabalho**: turnos com minigame (XP e níveis) e **sua empresa**. **Submundo**: caixa 2, propina, contrabando e desvio (só quem tem cargo) — rendem dinheiro sujo e podem **vazar** (multa, cadeia, escândalo que derruba a candidatura); lavagem pela empresa ou por laranja. **Mercado**: PIB, Selic, inflação, desemprego, dólar, salário mínimo e Ibovespa, o ranking dos mais ricos e as notícias.
- **Integra com a eleição**: o **fundo eleitoral** e a **conta de campanha** pagam as ações da campanha em dinheiro (1 ponto de verba = R$ 10 mil); quem vence passa a receber o **salário do cargo** (presidente, governador, senador, deputado) todo mês, com IR; os **indicadores e os escândalos** entram no humor do eleitorado simulado no dia da votação.
- **Como funciona por dentro**: o mundo (indicadores e bolsa) é determinístico — a semente, as datas e os choques do admin bastam para todo navegador ver os mesmos números, sem servidor. O estado de cada jogador é um documento único, alterado por **transação** do banco; salários, parcelas, juros, aluguéis e vazamentos são “liquidados” mês a mês quando o jogador abre o app ou age (idempotente). Os cálculos vivem em `lib/eco/` e têm testes (`npm run test:eco`).
- **Limite honesto**: como o site não tem servidor próprio, as regras do banco garantem o básico (ninguém lê o saldo dos outros, saldos não ficam negativos, Pix só se envia a partir da sua conta), mas um jogador técnico poderia mexer nos próprios números. A aba **Admin → Economia → Jogadores** recalcula o patrimônio pelo motor e marca com ⚠️ quem não bate com o ranking público; o admin também ajusta saldos, solta presos e agenda **choques** (ex.: Selic +3).

## Fluxo do evento
1. **Admin** abre *Painel Admin → Cronograma*, escolhe os **cargos**, marca as datas e clica *Iniciar temporada*: registro (início/fim), campanha (início/fim), urnas (abrem/fecham), **apuração (só o início)** e posse (opcional). Eventos extras aparecem no **Calendário** (mesmo visual do Legado). Não há botão de "iniciar": o relógio do servidor decide a fase.
2. **Registro**: cada jogador cria o **perfil** (nome, foto, estado) e envia a candidatura (cargo, número, partido ou chapa própria, lema).
3. Quando o registro acaba, o **motor julga sozinho** (foto/nome no perfil, dígitos do número, número livre na disputa, sigla coerente, mínimo de candidatos) e publica a lista oficial. O admin só pode forçar o julgamento ou decidir um caso à mão.
4. **Campanha** nos grupos; o site guarda a lista oficial e o contato de cada campanha.
5. **Votação**: caderno de eleitores → impressora → cabine (clica no oval ou escreve o número) → revisão → envelope de sigilo → **scanner** (recusa marca dupla, avisa disputa em branco) → arrasta a cédula até a fenda → "EU VOTEI". Uma conta, uma cédula. O voto é gravado sem ligação com a conta.
6. **Apuração** no horário de início, sem hora para acabar (ver abaixo). O último precinct encerra.
7. **Posse**: se houver presidente eleito, o motor grava o governo e libera o **Gabinete** só para ele (e o admin).

## Configurar (15 min)
1. Firebase: **crie um projeto novo** (as regras deste site substituem as do banco). Ative *Authentication → Google* e *E-mail/senha*, e crie o *Realtime Database*.
2. Cole `database.rules.json` em *Realtime Database → Regras* e publique.
3. Copie `.env.local.example` para `.env.local` e preencha (chaves do app Web).
4. `npm install` → `npm run dev` (ou suba na Vercel com as mesmas variáveis).
5. Entre no site, abra *Perfil* e copie o seu UID. No Realtime Database crie `admins/<seu UID> = true`. Recarregue: aparece o **Painel Admin**.
6. (Recomendado) defina `FIREBASE_DB_SECRET` e `NEXT_PUBLIC_SITE_URL`: com isso o **servidor** congela a contagem e o Discord consegue buscar as fotos. Sem o segredo, a contagem é congelada pelo navegador do admin com o site aberto.

## Gabinete: Discord e WhatsApp
*Gabinete → Canais*: cole o webhook do Discord (Configurações do canal → Integrações → Webhooks) e use **Testar**. O ato sai como embed (faixa colorida, título numerado, artigos, campos, foto do nomeado, banner, rodapé). Para WhatsApp não existe webhook oficial grátis: o site faz um POST (https) com o texto formatado para uma API sua (Evolution API, Z-API, Whapi, n8n, Make…); sem API, use **Copiar texto** ou **Abrir no WhatsApp**. Tipos de ato: decreto, lei, MP, nomeação (com foto), pronunciamento, anúncio, consulta popular (placar ao vivo no site), estado de emergência, veto e indulto.

## Testes
`npm test` (fluxo completo, campanha, **telas** — urna de ponta a ponta, envelope, banner, todas as páginas e abas do admin — e motor). `npm run test:ui` roda só os testes de tela, `npm run test:edge`, `npm run test:deputado`, `npm run typecheck`, `npm run build`. `npm run preview` usa um banco em memória (precisa de um `scripts/preview/seed.ts` seu; está vazio).

## Limites que você precisa saber
- **Não testei no navegador nem no emulador do Firebase** (sem browser neste ambiente): compilação, tipos e a lógica (testes acima) estão verificadas; telas e regras do banco merecem o seu teste antes do evento. Faça um ensaio com *Painel Admin → Testes* e com 2–3 contas.
- A duração da contagem (8 a 18 h) é sorteada pela semente; para mudar a faixa, edite `COUNT_HOURS` em `lib/engine/ApurationEngine.ts`.
- Fotos ficam no próprio banco (miniatura 160 px e foto 480 px); só a foto é pública (`/api/foto/<uid>`), o resto do perfil exige login.
- O estado do eleitor só pode ser escolhido uma vez (mudança só pelo admin).


---

## Grande atualização — o que mudou

**Motor central.** Nada é sorteado nas ações do jogador: o motor lê o que a pessoa FEZ (texto escrito, escolhas, minigames) e calcula conhecimento, aprovação e rejeição.
`lib/jogo/avaliador.ts` (lê textos) · `lib/jogo/acoes.ts` (resolve campanha) · `lib/jogo/governo.ts` (governo, movimentos, economia) · `lib/jogo/motor.ts` (junta tudo) · `lib/debate/core.ts` (debate).

- **Campanha:** 15 ações com mecânica própria (discurso + ritmo da plateia, conversas de rua, santinho, post, entrevista com cronômetro, programa de TV, debate-treino, ataque com provas, resposta a crises, proposta com custo, jantar de doadores, aliança…). `components/campanha/Interacoes.tsx`.
- **Governo (`/governar`):** quem toma posse recebe situações com prazo; responder bem sobe a aprovação, **omissão pune** e o governo se desgasta sozinho. As áreas viram choques no PIB, inflação e desemprego. Cidadãos criam **movimentos** (abaixo-assinado, protesto, greve, boicote, panelaço, “Fora, governante!”); com apoios e motivo legítimo derrubam a aprovação.
- **Debate (`/debate`):** palco 3D (three.js), púlpitos em arco ou formato americano, personagem de terno personalizável, plateia, cronômetro animado, voz por WebRTC (só quem tem a vez transmite), legendas ao vivo e modo texto. O motor lê as falas; plateia vota; o desempenho vira ação de campanha. Admin → Debate configura temas, perguntas e tempos.
- **Trabalho:** 13 profissões, cada uma com seu minigame; contagem regressiva de cada turno.
- **Pesquisas:** uma pergunta de voto, eleitorado fictício sempre incluído, rejeição/2º turno/avaliação do governo derivados das mesmas entrevistas. Layout de celular corrigido.
- **Apuração:** “Urnas apuradas”; voto útil (placar parelho como nas eleições reais); Admin → Cronograma define a duração (manual ou “o motor decide”).
- **Anúncios do Discord:** a imagem agora vai ANEXADA na mensagem (o servidor baixa/desenha e confere a imagem); aba “Enviar arquivo”; botão “Verificar imagem”. Admin → Governo → “Discord do motor” anuncia crises, omissões, movimentos e debates sozinho.

### Por que a apuração ficou em 0% (e como isso foi fechado)
O plano da apuração só era gravado se um navegador de **admin** estivesse aberto na hora (ou se o servidor tivesse `FIREBASE_DB_SECRET`). Sem nenhum dos dois: 0% para sempre, sem aviso. Agora qualquer jogador logado congela o plano na hora certa (as regras aceitam só a **primeira** gravação, depois do início, com `salt` do servidor); há faixa de diagnóstico, nova tentativa automática e conferência do plano contra as cédulas (Admin → Cronograma → Conferência).

### ⚠️ Publique as regras do Firebase
O arquivo `database.rules.json` mudou (plano, governo, movimentos, debate, limites de dinheiro). **Publique-o** no Firebase (Realtime Database → Regras) antes de usar.

### Testes
`npm test` roda tudo, incluindo um **simulador das regras do Firebase** (`scripts/rules-sim.ts` + `scripts/test-rules.ts`): se alguém alterar as regras e quebrar a apuração ou abrir uma brecha, o teste falha. A voz (WebRTC), o reconhecimento de fala e o render 3D dependem do navegador: teste-os numa sala real com 2+ aparelhos. Para redes restritivas configure TURN (`NEXT_PUBLIC_TURN_URL`, `NEXT_PUBLIC_TURN_USER`, `NEXT_PUBLIC_TURN_CRED`).


## Atualização grande (dezembro)
- **Motor do eleitor novo** (`MOTOR_ELEITOR.md`): o NPC vota pela campanha (conhecimento, aprovação, rejeição), calibrado com as eleições presidenciais reais; "por quê?" calculado pelo motor na tela de resultados.
- **Admin → Urna & Apuração → Imagem da apuração**: arte 1280×720 (PNG ×2) para baixar, copiar ou enviar direto a um webhook do Discord.
- **Trabalho → Mesa de Operações**: aquisição de empresas em 4 fases (alto risco, prêmio de até ~R$ 400 mil conforme a economia).
- **Calendário do jogo**: mês = N dias reais, "Mês X · dia Y", tick às 08:00, fechamento do mês.
- **Governança + Novo ciclo eleitoral** e contagens regressivas redesenhadas (Resumo).
- **Pesquisas**: apagar passou a funcionar (regras do banco corrigidas) e mostra o erro se o Firebase recusar. **Publique de novo o `database.rules.json`.**
- Camada de animações (`app/epic.css`), com `prefers-reduced-motion` respeitado.
