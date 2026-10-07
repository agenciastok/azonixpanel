# SlimFlix — Painel OTT/IPTV

Backend e painel administrativo para um ecossistema de app OTT/IPTV, com Next.js (App Router),
Tailwind CSS, Lucide Icons e Supabase (PostgreSQL).

O app de TV/mobile nunca fala direto com o Supabase: ele consome apenas o endpoint de handshake.

## Configuração

Produção: [https://slimplaypanel.vercel.app](https://slimplaypanel.vercel.app)

```bash
npm install
cp .env.example .env.local   # preencha os valores
npm run dev
```

| Variável | Onde encontrar |
| --- | --- |
| `APP_URL` / `NEXT_PUBLIC_APP_URL` | URL pública do painel. Produção: `https://slimplaypanel.vercel.app` |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → Data API |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API Keys → `service_role` |
| `ADMIN_PASSWORD` | Senha única de acesso ao painel, definida por você |
| `AUTH_SECRET` | `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |

A `service_role` key ignora RLS e **nunca** pode ser prefixada com `NEXT_PUBLIC_`.

## Banco de dados

A migration fica em `supabase/migrations/20261002120000_init_ott_schema.sql`. Aplique com a CLI
(`supabase db push`) ou colando o conteúdo no SQL Editor do Supabase.

- **`dns_servers`** — servidores parceiros. O `partner_code` de 9 dígitos é gerado por um trigger
  no Postgres (`slimflix_private.generate_partner_code`), que repete o sorteio até achar um código
  livre. Gerar no banco, e não na aplicação, elimina a corrida entre dois cadastros simultâneos.
- **`app_users`** — dispositivos vinculados a uma DNS, com as credenciais do servidor parceiro.
  Um índice único em `(dns_id, mac_address)` impede o mesmo MAC duplicado na mesma DNS, e um
  trigger normaliza o MAC em maiúsculas para que a unicidade não dependa do formato enviado.

As duas tabelas têm RLS habilitado **sem policies**, e `anon`/`authenticated` não têm grants. Isso
fecha a Data API: todo acesso passa pelo backend usando a `service_role` key.

## API pública

### `POST /api/v1/handshake`

Único endpoint consumido pelo aplicativo.

```json
{ "code": "842682506", "mac": "EE:9E:C1:11:E0:BE" }
```

Resposta `200` com o dispositivo já liberado:

```json
{
  "status": "success",
  "dns_id": 19,
  "dns_url": "http://servidor.com:8080",
  "registered": true,
  "user_data": { "username": "796889114", "password": "377137574", "pin": "0000" }
}
```

Quando o código é válido mas o MAC ainda não foi vinculado no painel, a resposta continua `200`
com `registered: false` e `user_data: null` — o app recebe a DNS e deve exibir a tela de ativação.

| Situação | Status | Corpo |
| --- | --- | --- |
| `code` ou `mac` fora do formato | `400` | `{ "status": "error", "message": "..." }` |
| Código de parceria inexistente | `404` | `{ "status": "error", "message": "Código de parceria inválido." }` |
| DNS cadastrada mas inativa | `400` | `{ "status": "error", "message": "Esta DNS está inativa..." }` |

O MAC é aceito como `AA:BB:CC:DD:EE:FF`, `AA-BB-...` ou 12 dígitos hex sem separador, e
normalizado antes da consulta.

## Painel

`/dashboard/dns` e `/dashboard/users`, protegidos por um cookie de sessão assinado (HMAC-SHA256,
12 h) validado no layout do dashboard. O login fica em `/login`.

As operações de escrita usam Server Actions, não rotas REST — assim o painel não cria nenhum
endpoint de mutação exposto na internet. Cada action revalida a sessão antes de tocar no banco.

## Estrutura

```
src/
├── app/
│   ├── actions/              Server Actions (auth, dns, users)
│   ├── api/v1/handshake/     Endpoint público consumido pelo app
│   ├── dashboard/            Layout com sidebar + páginas dns/users
│   └── login/
├── components/
│   ├── dns/ users/           Tabelas + modais de cada módulo
│   └── ui/                   Modal, campos de formulário, botões
└── lib/
    ├── auth.ts   data.ts   env.ts   supabase.ts   types.ts   validation.ts
supabase/migrations/
```

## Pendências conhecidas

- O handshake não tem rate limiting. Em produção, um código de 9 dígitos é enumerável por força
  bruta: coloque um WAF/rate limit na frente da rota antes de abrir ao público.
- As senhas do servidor parceiro são armazenadas em texto plano porque o app precisa recebê-las
  para autenticar no painel do parceiro. Restrinja o acesso ao banco e ao painel.
- O painel usa uma senha única compartilhada. Para múltiplos operadores, troque por Supabase Auth.
