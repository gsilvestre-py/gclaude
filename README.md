# Dois ou Oito · pelada app

App para organizar peladas pelo celular: lista de chegada, sorteio de times, partida ao vivo com placar e cronômetro, rodízio de quem sai, histórico, estatísticas e ranking.

É um web app (PWA): abre no navegador e pode ser instalado na tela inicial do Android e do iPhone. Os dados ficam no Supabase, então todos os celulares do grupo veem a mesma partida em tempo real.

## O que tem

- **Contas**: login com nome de usuário e senha, sem e-mail.
- **Grupos**: cada pelada é um grupo. Quem cria é administrador; só administradores alteram dados.
- **Peladeiros**: foto, nível de 0 a 5 estrelas, de meia em meia (usado para equilibrar os times), até 3 posições, camisa, pé preferido, ativo/inativo.
- **Partidas**
  - Lista de chegada com reordenação.
  - Sorteio em 3 modos: ordem de chegada, nível técnico, ou ordem + nível técnico.
  - Cores dos times, ajuste manual e duração da partida escolhida na hora de começar (fica salva para as próximas).
  - Jogadores por time escolhidos no sorteio ou nos times já montados: diminuir devolve os últimos a chegar para o início da fila; aumentar puxa os próximos da fila, o mais forte para o time mais fraco.
  - Apito de árbitro ao iniciar a partida.
  - Cronômetro sincronizado pelo servidor, tempos, pausa, aviso sonoro no fim do tempo.
  - Gol (com assistência), gol contra, cartões, substituição, jogador que saiu, desfazer o último lance (inclusive substituição).
  - Limite de gols encerra a partida automaticamente.
  - "Quem sai?": entram os próximos da fila; se faltar gente, completa com quem jogou menos hoje.
- **Link da mesa** (controle em vários celulares): o administrador toca em **Compartilhar controle** na tela Partidas e manda o link (QR code, WhatsApp ou copiar). Quem abre diz só o nome, sem criar conta, e controla a pelada do dia: chegada, sorteio, tempo, gols e assistências, cartões, substituições, encerrar e montar a próxima. Peladeiros, estrelas, configurações e histórico continuam só com administradores, assim como encerrar a pelada.
  - Um link novo a cada pelada. Vale por 12 horas ou até a pelada ser encerrada; o administrador pode cancelar o link, gerar outro ou tirar um celular da mesa.
  - Cada lance mostra quem marcou ("marcado por João"). Se dois celulares marcam gol do mesmo time em poucos segundos, o segundo pergunta se é outro gol. Gol marcado em outro celular aparece como aviso.
  - Precisa do login anônimo ligado no Supabase (veja a Configuração).
- **Histórico**: partidas por dia ou período, detalhes, edição e exclusão de lances (placar e resultados são recalculados). Exclusão de uma partida ou de todas as do período (útil para apagar testes); estatísticas e ranking deixam de contá-las.
- **Apagar testes**: exclua as partidas no Histórico; depois os peladeiros de teste podem ser excluídos em Peladeiros.
- **Estatísticas e Ranking**: Vitória = 3, Empate = 1, Gol = 0,5, Assistência = 0,3.
  - **Gerar imagem**: o ranking do período em PNG para o WhatsApp (1080 px, formato 4:5). Se não couber, continua em mais imagens; dá para compartilhar todas juntas ou baixar.
- **Lista de cobrança** (administradores): quem esteve na pelada, numerado, com o valor e a chave Pix, para copiar ou mandar no WhatsApp. Fica na tela Partidas (durante a pelada e, depois de encerrar, a da última pelada) e no Histórico, ao escolher um dia.
  - Entra quem marcou chegada e quem jogou alguma partida, na ordem de chegada (ou de A a Z). Dá para desmarcar quem não paga naquele dia.
  - O valor e a chave Pix ficam guardados no aparelho para a próxima pelada.
- **Configurações**: jogadores por time, número de tempos, limite de gols, contar gols contra, manter a tela ligada.

## Correções em relação ao app antigo

- Nível do jogador simplificado: só estrelas de 0 a 5 (de meia em meia), sem ficha de atributos.
- Quem entra como substituto recebe vitória/empate/derrota e seus gols contam no ranking.
- Fila, times e partida ficam no banco, não no navegador: sincronizam entre celulares e não se misturam entre grupos.
- Cancelar uma partida não deixa partida "em andamento" perdida no banco.
- Editar um lance no histórico recalcula placar, assistências e resultados.
- As configurações de número de tempos, gols contra (nas estatísticas) e tela ligada agora funcionam.
- Jogador expulso não pode voltar na mesma partida.

## Configuração

### 1. Criar o projeto no Supabase

1. Crie um projeto gratuito em [supabase.com](https://supabase.com).
2. No painel, abra **SQL Editor** e rode, **um de cada vez e na ordem**, os arquivos da pasta `supabase/migrations`:
   1. `20261209120000_initial_schema.sql`
   2. `20261209150000_star_rating.sql`
   3. `20261209160000_half_stars.sql` (se o 2 foi pulado, este faz o trabalho dos dois)
   4. `20261209170000_start_match_minutes.sql`
   5. `20261209180000_delete_players_of_cancelled_matches.sql`
   6. `20261209190000_match_links.sql` (link da mesa; este pode ser rodado de novo sem erro)
   - Ou, com a [CLI do Supabase](https://supabase.com/docs/guides/cli): `supabase link --project-ref <ref>` e `supabase db push`.
   - Para conferir, rode `supabase/verificar_instalacao.sql`: a resposta deve ser "OK: o banco está completo", ou diz qual script falta. Cada script roda uma vez só; rodar de novo dá erro de "already exists".
3. Em **Authentication → Sign In / Providers → Email**, **desligue "Confirm email"** e salve. O login é por nome de usuário, sem e-mail, então não há como confirmar (veja "Contas" abaixo).
   - Na mesma página, ligue **"Allow anonymous sign-ins"** e salve. É o que deixa quem abre o link da mesa entrar sem conta. Sessões anônimas só enxergam a pelada do link e não podem criar grupos.
4. Em **Authentication → URL Configuration**, coloque o endereço onde o app vai rodar (ex.: `https://seu-app.vercel.app`).

### 2. Variáveis de ambiente

O arquivo `.env.production` já traz o endereço e a chave pública (publishable) do projeto Supabase do app; é ele que a versão publicada usa, em qualquer hospedagem. Para usar outro projeto, troque os dois valores nesse arquivo (estão em **Project Settings → API**).

Para desenvolvimento local, copie `.env.example` para `.env.local` e preencha do mesmo jeito.

Use só a chave **anon / publishable** (pública). Nunca coloque a chave secreta (`service_role`) no app nem no repositório.

### 3. Rodar

```bash
npm install
npm run dev        # desenvolvimento em http://localhost:5173
npm run build      # gera a versão de produção em dist/
```

### 4. Publicar

Não é preciso configurar variáveis em nenhuma hospedagem: elas vêm do `.env.production`.

**Vercel** (plano gratuito Hobby):

1. Em [vercel.com](https://vercel.com), entre com sua conta do GitHub e clique em **Add New → Project**.
2. Escolha este repositório e clique em **Deploy**. O `vercel.json` já cuida das rotas.

**Netlify**: importe o repositório; o `netlify.toml` já define build, pasta `dist` e rotas.

**Cloudflare Pages**: importe o repositório, com comando de build `npm run build` e pasta `dist`.

Depois de publicar, coloque o endereço gerado no Supabase, em **Authentication → URL Configuration → Site URL**.

## Contas

Cada pessoa se cadastra com **nome de usuário e senha**, sem e-mail. O Supabase Auth exige um e-mail, então o app guarda o usuário como um endereço interno `usuario@pelada.invalid`. O domínio `.invalid` é reservado e nunca recebe mensagens, por isso a confirmação de e-mail precisa estar desligada.

Contas criadas antes com e-mail de verdade continuam entrando: basta digitar o e-mail no campo "Nome de usuário".

**Senha esquecida**: sem e-mail não há recuperação automática. Quem administra o Supabase cria uma senha nova no **SQL Editor**:

```sql
update auth.users
set encrypted_password = extensions.crypt('NOVA-SENHA', extensions.gen_salt('bf'))
where email = 'joao.silva@pelada.invalid';
```


## Testes

```bash
npm test             # regras de sorteio, rodízio, estatísticas, relógio e estrelas
npm run typecheck
npm run lint
```

O banco tem testes de cenário (permissões, partida, substituição, desfazer, encerrar, edição no histórico, exclusão de grupo, e o link da mesa: entrar, controlar a partida, o que o convidado não pode fazer, cancelar, expirar, tirar um celular) que rodam num PostgreSQL local:

```bash
PGHOST=... PGPORT=... supabase/tests/run_local.sh
```

## Estrutura

```
supabase/migrations/   esquema do banco, regras de acesso (RLS), funções e storage
supabase/tests/        teste de cenário do banco
src/domain/            regras puras (sorteio, rodízio, estatísticas, relógio, estrelas) com testes
src/data/              acesso ao Supabase (consultas, funções, tempo real)
src/features/matches/  tela de partidas (chegada, sorteio, jogo ao vivo, próximos)
src/features/mesa/     link da mesa: compartilhar (admin) e a tela de quem entra pelo link (/mesa/...)
src/pages/             demais telas
src/components/        componentes de interface
```
