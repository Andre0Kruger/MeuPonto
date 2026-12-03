# MeuPonto (`0.1.2`)
Aplicativo web mobile-first instalável no Chrome Android (`PWA`) para bater ponto de tarefas entre usuários autorizados em um arquivo `.env.json` local.

## Configuração do Zero (Passo a Passo)
1. Instale as dependências na raiz do repositório:
```bash
npm install
```
2. Crie o `.env` a partir do template `.env.example` (`Copy-Item .env.example .env` no PowerShell ou `cp .env.example .env` no bash).
   - Para rodar só no navegador com `localStorage` (sem Firebase), deixe `VITE_USE_LOCAL_MOCK=true`.
   - Para conectar ao seu Firebase, deixe `VITE_USE_LOCAL_MOCK=false`, preencha `FIREBASE_PROJECT_ID` com o ID do projeto no Firebase Console e copie as 6 chaves Web de `firebaseConfig` (`VITE_FIREBASE_*`).
3. Crie o `.env.json` a partir de `.env.json.example` (`Copy-Item .env.json.example .env.json`) e preencha os usuários em `users`:
```json
{
  "users": [
    {
      "email": "admin@example.com",
      "aliases": ["admin.alias@example.com"],
      "defaultName": "Pessoa 1",
      "role": "admin"
    },
    {
      "email": "membro@example.com",
      "aliases": ["membro.alias@example.com"],
      "defaultName": "Pessoa 2",
      "role": "member"
    }
  ]
}
```
   - `email`: email canônico usado como ID do documento em `profiles`.
   - `aliases`: variantes opcionais (ex.: email Gmail com ou sem ponto) que serão mapeadas para o mesmo `email` canônico. Por quê? Para não dividir relatórios nem tarefas entre dois perfis da mesma pessoa.
   - `defaultName`: nome inicial exibido antes de o usuário personalizar o perfil.
   - `role`: `'admin'` (pode excluir documentos em `profiles`) ou `'member'`.
4. Gere os arquivos locais do Firebase (`firestore.rules` e `.firebaserc`, ambos ignorados pelo Git):
```bash
npm run firebase:prepare
```
5. No Firebase Console do seu projeto (`{{FIREBASE_PROJECT_ID}}`), confira 3 travas no **Authentication**:
   - Ative os provedores **Google** e **Email/senha** em `Authentication -> Sign-in method` (sem login por link de email).
   - Desative **Enable create (sign-up)** em `Authentication -> Settings -> User actions` para impedir cadastro público de terceiros.
   - Libere o domínio `{{FIREBASE_PROJECT_ID}}.web.app` em `Authentication -> Settings -> Authorized domains` para o popup do Google funcionar no celular.
6. Publique regras, índices e build no Firebase Hosting:
```bash
npm run deploy
```

## Como Adicionar Mais Pessoas (2, 3 ou N usuários)
1. Abra o `.env.json` local e adicione novos itens no array `users` (com `email`, `aliases` se houver, `defaultName` e `role` igual a `'admin'` ou `'member'`).
2. Rode `npm run firebase:prepare` para atualizar a whitelist dentro de `firestore.rules`.
3. Rode `npm run deploy` para publicar o novo build com a lista atualizada e aplicar as novas regras no Firestore.

## Links Rápidos do Firebase (`{{FIREBASE_PROJECT_ID}}`)
Substitua `{{FIREBASE_PROJECT_ID}}` pelo mesmo valor preenchido na variável `FIREBASE_PROJECT_ID` do seu `.env` local:
- **App PWA no ar (abrir no Chrome do Android)**: `https://{{FIREBASE_PROJECT_ID}}.web.app`
- **Painel Geral Firebase**: `https://console.firebase.google.com/project/{{FIREBASE_PROJECT_ID}}/overview`
- **Banco de Dados (ver/editar coleções e registros)**: `https://console.firebase.google.com/project/{{FIREBASE_PROJECT_ID}}/firestore/databases/-default-/data`
- **Regras de Segurança do Banco**: `https://console.firebase.google.com/project/{{FIREBASE_PROJECT_ID}}/firestore/databases/-default-/rules`
- **Usuários logados (Authentication -> Users)**: `https://console.firebase.google.com/project/{{FIREBASE_PROJECT_ID}}/authentication/users`
- **Provedores de Login (Google / Email e Senha)**: `https://console.firebase.google.com/project/{{FIREBASE_PROJECT_ID}}/authentication/providers`
- **Hospedagem (Firebase Hosting)**: `https://console.firebase.google.com/project/{{FIREBASE_PROJECT_ID}}/hosting/sites`

## Instalar no Celular Android (Chrome PWA)
1. Abra `https://{{FIREBASE_PROJECT_ID}}.web.app` no Google Chrome do Android.
2. Entre com **Entrar com Google** usando uma das contas cadastradas no `.env.json` ou entre com Email e Senha (depois de definir uma senha na tela de Perfil).
3. Toque no menu do navegador (`⋮` no canto superior direito) e escolha **Adicionar à tela inicial** ou **Instalar aplicativo**.
4. Depois de instalado, o app abre em tela cheia e grava no cache local do celular se a internet cair, sincronizando quando o sinal voltar.

## Comandos do Dia a Dia
Rode todos os comandos na raiz do repositório:
- `npm run dev`: sobe o Vite em desenvolvimento local (usa `.env.json`, ou `.env.json.example` quando `VITE_USE_LOCAL_MOCK=true` ou se `.env.json` ainda não existir).
- `npm run lint`: valida tipos TypeScript no modo estrito (`tsc --noEmit`).
- `npm run firebase:prepare`: gera `firestore.rules` e `.firebaserc` a partir dos templates usando `.env` e `.env.json`.
- `npm run build`: valida tipos e gera o pacote de produção em `dist/`.
- `npm run deploy`: executa `firebase:prepare`, `build` e publica `hosting`, `firestore:rules` e `firestore:indexes`.
- `npm test`: roda os testes unitários no Vitest usando sempre os usuários fictícios de `.env.json.example`.
- `npm run test:e2e`: roda os testes E2E no Playwright em viewport mobile (`360x780`) usando sempre `.env.json.example`.

## Como Ver os Dados no Banco (Guia das Coleções do Firestore)
O Firestore é a fonte da verdade na nuvem e organiza os dados em 3 coleções principais (`https://console.firebase.google.com/project/{{FIREBASE_PROJECT_ID}}/firestore/databases/-default-/data`). As consultas usam ordenação e filtro em campo único, dispensando índices compostos manuais (`firestore.indexes.json` vazio):

### `profiles` (1 documento por pessoa, ID = email canônico)
- `email`: email canônico do perfil (ex.: `admin@example.com` ou `membro@example.com`). Se o usuário entrar pelo Google usando um alias cadastrado em `.env.json`, o app mapeia para o mesmo documento.
- `displayName`: nome exibido no topo do app, nos relatórios e nas justificativas.
- `role`: `'admin'` ou `'member'`.
- `uid`: ID único do usuário no Firebase Auth (fica `null` se outro usuário lançar um ponto esquecido para ele antes do primeiro login).
- `updatedAt`: timestamp em milissegundos (`epoch ms`) da última atualização do perfil.
- **Senha não fica aqui**: senhas nunca são gravadas no Firestore. Elas ficam no Firebase Authentication (ou em `meuponto:v1:passwords` no modo demonstração local).

### `tasks` (catálogo de tarefas)
- `id`: ID do documento no Firestore.
- `name`: nome exibido da tarefa (ex.: `"Lavar louça"`).
- `nameNormalized`: nome em minúsculas, sem acentos e sem espaços sobrando (impede tarefas duplicadas).
- `active`: `true` aparece nas sugestões da tela de Ponto; `false` oculta das sugestões mantendo o histórico intacto nos relatórios antigos.
- `createdByEmail`: email canônico de quem cadastrou a tarefa.
- `createdAt` e `updatedAt`: timestamps em milissegundos (`epoch ms`).

### `timeEntries` (cada batida de ponto: aberta, fechada ou ajustada)
- `id` e `userId`: ID do registro e UID do usuário que realizou a tarefa.
- `userEmail`: email canônico de quem fez a tarefa.
- `status`: `'open'` (ponto em andamento; não entra na soma dos relatórios) ou `'closed'` (ponto encerrado; entra nos relatórios).
- `taskIds`: lista com os IDs das tarefas marcadas na batida.
- `taskSnapshots`: cópia `{ id, name }` de cada tarefa na hora da batida (resguardo caso a tarefa mude de nome depois).
- `startAt`: horário de início em milissegundos (`epoch ms`).
- `endAt`: horário de fim em milissegundos (`epoch ms`, fica `null` enquanto `status === 'open'`).
- `durationSeconds`: total de segundos do ponto (fica `null` enquanto `status === 'open'`). Em pontos com mais de uma tarefa, o relatório divide esse valor igualmente (`durationSeconds / taskIds.length`).
- `hasAdjustment`: `true` se o ponto foi ajustado depois ou lançado como ponto esquecido; `false` em ponto normal.
- `adjustmentType`: `'edited'` (ajuste em ponto existente), `'manual_forgotten'` (ponto esquecido lançado depois) ou `null`.
- `justification`: texto da justificativa obrigatória (`null` quando `hasAdjustment === false`).
- `originalStartAt` e `originalEndAt`: horários originais guardados antes da primeira edição para manter histórico auditável (`null` em pontos nunca editados).
- `adjustedByEmail` e `adjustedAt`: email canônico de quem ajustou e timestamp do ajuste (`null` em ponto normal).
- `createdAt` e `updatedAt`: timestamps em milissegundos (`epoch ms`).

### Como ler timestamps (`epoch ms`) e corrigir dados
- Todos os campos de data (`startAt`, `endAt`, `createdAt`, `updatedAt`, `originalStartAt`, `originalEndAt`, `adjustedAt`) estão em milissegundos (`epoch ms`) = milissegundos desde `01/01/1970 00:00:00 UTC` (13 dígitos, ex.: `1770000000000`).
- **Conversão rápida para hora local**: no Console do navegador (`F12`), execute `new Date(1770000000000).toLocaleString('pt-BR')`.
- **Para corrigir um ponto no dia a dia (recomendado)**: use a aba **Ajustes** dentro do app. Ela converte para o fuso local, recalcula `durationSeconds`, fecha ponto `open` esquecido e exige justificativa.
- **Para conferir ou corrigir direto no Console**: filtre `timeEntries` por `userEmail` ou `status`. Se editar `startAt` ou `endAt` manualmente no banco, atualize também `durationSeconds` (`Math.round((endAt - startAt) / 1000)`). Excluir documentos em `timeEntries` é bloqueado nas regras (`allow delete: if false`) para preservar o histórico.
