# EscalaOff — Escala Offshore

App web (mobile-first, PT-BR) para quem trabalha embarcado: mostra o status do ciclo, conta os dias até o desembarque/embarque e projeta a escala.

## Funcionalidades

- **Início**: status atual (Embarcado / De folga / Hotel), contagem regressiva, progresso do ciclo, datas de desembarque, hotel e próximo embarque, projeção de 14 dias, saldo do mês, curso mais próximo do vencimento, tarefas e feriados.
- **Escala**: calendário mensal colorido por status, feriados nacionais (inclusive os móveis, como Carnaval e Corpus Christi), resumo do mês e eventos.
- **Folgas (Comparador)**: escolha os participantes, o período (mês, trimestre ou ano) e o mínimo de dias; o calendário compartilhado mostra dias com todos de folga, parcial ou ninguém livre, e os melhores períodos para viajar viram um evento `.ics` com um toque.
- **Finanças**: entradas e saídas por mês, com saldo.
- **Mais**: configuração da escala (regime livre, ex.: 14x14, 21x21, 28x28, 14x21), cursos e certificações com alerta de vencimento, tarefas, exportação `.ics` (Google Agenda, Outlook, Apple), backup e restauração em JSON.
- Tema claro e escuro, notificações (cursos vencendo, tarefas atrasadas ou de prioridade alta, hotel próximo).

Novidades:

- **Edição** de lançamentos, cursos, tarefas e amigos, e **Desfazer** ao excluir.
- **Toque em um dia** do calendário para ver detalhes, adicionar tarefas no dia ou marcar que **o embarque mudou** (atraso/adiantamento): o ciclo passa a contar dali.
- Valores em reais aceitam `1.250,90`.
- Aviso de **dados de exemplo** com opção de começar com os seus.

Onde ficam os dados: no navegador (`localStorage`). Aberto pelo claude.ai, o app também guarda tudo num documento privado da sua conta, então os dados aparecem no celular e no computador.

## Regras da escala

O ciclo tem `dias embarcado + dias de folga`. A partir de uma data de embarque de referência:

| Posição no ciclo | Status |
| --- | --- |
| `0 … embarcado-1` | Embarcado (posição 0 = dia do embarque) |
| `embarcado` | Folga: o dia do desembarque já conta como 1º dia de folga |
| `embarcado … ciclo-2` | Folga |
| `ciclo-1` | Hotel (véspera do próximo embarque) |

## No ar

- Site: https://escalaoff.netlify.app — no celular, use "Adicionar à tela inicial" para instalar como app (funciona offline).

## Documentos, ajustes na escala e voos

- **Documentos e certificados** (`#documentos`): ASO, CBSP, HUET, NRs, STCW, CIR, passaporte, CNH e outros; status Vencido/Crítico (≤30 dias)/Atenção (≤90)/Em dia, busca, filtro Obrigatórios/Pessoais e lembretes aos 90, 60, 45 e 30 dias.
- **Ajustes na escala** (no dia do calendário): dobra, férias, folga extra e hora extra. O motor (`Engine.getDayStatus`) aplica os ajustes por cima do ciclo e recalcula desembarque, embarque, hotel, contagens e o .ics.
- **Meus voos** (`#voos`): voos de embarque/desembarque ligados à escala, aviso no Início, links para o painel público do offvoos.com.br (base) e para o alerta no Telegram (unidade).
- **Radar ao vivo**: posições ADS-B da [OpenSky Network](https://openskynetwork.github.io/opensky-api/rest.html) sobre as bacias de Campos e Santos. O aparelho consulta a OpenSky direto (cota grátis por aparelho); `/api/radar` é a reserva no servidor, com cache de 60 s e uso opcional de `OPENSKY_CLIENT_ID`/`OPENSKY_CLIENT_SECRET`.

## Embarque, dobras, lembretes e exportação

- **Exportar a tabela de folgas** (tela Folgas → Excel / Imagem): planilha `.xlsx` com as cores da escala (EMB, E, DSB, DOB, HTL, FER) gerada no próprio aparelho por `js/xlsx.js`, e imagem PNG pronta para o WhatsApp. No celular abre a folha de compartilhamento.
- **Meu embarque** (`#embarque`): checklist com itens sugeridos que recomeça sozinho a cada embarque, e diário com anotações agrupadas por embarque.
- **Dobras e férias** (`#controle`): resumo por ano das dobras, férias (saldo do direito anual), horas extras e folgas extras, com valor estimado (diária de dobra × dias + hora extra × horas).
- **Lembretes no celular** (`#lembretes`): notificações de embarque, desembarque, documentos, voos e tarefas. Aparecem ao abrir o app; no Android com o app instalado também com ele fechado (Periodic Background Sync no `sw.js`). Para qualquer celular, há também um `.ics` com alarmes para a agenda.

## Contas e login

No site publicado, a primeira tela é o login (abas Entrar, Cadastrar e Recuperar):

- **Continuar com Google**: botão oficial do Google; o servidor confere o token no Google antes de abrir a sessão.
- **E-mail e senha**: senha guardada com PBKDF2 (210 mil iterações); 5 erros seguidos bloqueiam por 15 minutos.
- **Recuperar**: sem envio de e-mail; no cadastro aparece um código de recuperação de uso único.
- **Usar sem conta**: os dados ficam só no aparelho.

Os dados de cada conta ficam no Netlify Blobs (`netlify/functions/api.mjs`, lógica em `netlify/lib/core.mjs`), e aparecem em todos os aparelhos em que a pessoa entrar.

Para ativar o Google: crie um "ID do cliente OAuth" do tipo **Aplicativo da Web** no Google Cloud Console, com a origem `https://escalaoff.netlify.app`, e grave o ID na variável de ambiente `GOOGLE_CLIENT_ID` do site no Netlify.

## Como rodar

É um site estático: abra `index.html` no navegador ou sirva a pasta:

```bash
npm start   # http://localhost:8080
```

## Desenvolvimento

```bash
npm install
npm run build:css   # recompila css/app.css (Tailwind) após mudar classes
npm test            # testes do motor de cálculo
```

Estrutura:

- `index.html`: casca do app (cabeçalho, navegação)
- `js/engine.js`: motor de cálculo (status do dia, marcos, feriados, folgas em comum, ICS)
- `js/app.js`: estado, telas e interações
- `tailwind.config.js`: tokens de design (cores claro/escuro, tipografia, espaçamentos)
- `css/app.css`: CSS gerado (versionado para o app funcionar sem build)
