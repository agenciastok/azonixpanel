# API de dispositivos Roku — contrato de homologação

Etapa segura: o Roku se identifica no `POST /api/devices/ping` sem MAC fictício, sem cadastro automático e sem credenciais.

Não promover para produção até o cadastro autorizado existir. Os 226 Androids não são migrados.

## Identificador

| Item | Valor |
| --- | --- |
| API Roku | `GetChannelClientId()` — alfanumérico de **32 caracteres** |
| Não usar | `GetRandomUUID()` (UUID 36 chars com hífens) |
| Campo JSON | `platform_device_id` (sem prefixo) |
| Chave no banco | `roku:` + 32 chars minúsculos = **37** ≤ 64 |
| Extra | UUID com hífens, se enviado, é reduzido aos 32 hex. Não é o formato oficial. |
| Recusados | vazio, zeros, MAC, prefixo `roku:`, tamanho ≠ 32, caracteres fora de `[0-9a-z]` |

Não há migration. `lists.mac_address` continua FK para `device_macs`.

## Ambiente

| Ambiente | URL | Banco |
| --- | --- | --- |
| Produção | `https://slimplaypanel.vercel.app` | Supabase `amafwztxovvpghwqofmf` |
| Homologação (Preview `panel`) | `https://slimplaypanel-git-panel-slimplay.vercel.app` | **O mesmo projeto Supabase** — Preview e Production compartilham env |

O app Roku **não** recebe `service_role`, `AUTH_SECRET` nem senha de admin. Só chama HTTPS público.

Roku no ping: apenas `SELECT` em `device_macs`. Sem INSERT, UPDATE ou DELETE. `unknown` não cria linha e **não** inicia trial.

## Requisição Roku

```http
POST /api/devices/ping
Content-Type: application/json

{
  "platform": "roku",
  "platform_device_id": "abcdefghijklmnopqrstuvwxyz123456",
  "device_model": "Roku Ultra",
  "app_version": "1.0.0"
}
```

`mac` e `device_key` não são exigidos e não autenticam.

## Respostas Roku

### 200 unknown

Aparelho ainda não cadastrado. Nenhum write.

```json
{
  "ok": true,
  "platform": "roku",
  "device_status": "unknown",
  "registered": false,
  "blocked": false,
  "access": null,
  "days_remaining": null,
  "valid_until": null,
  "credentials_available": false
}
```

### 200 registered

Linha `roku:<id>` existe e a licença passa. Sem user, senha, URL, lists ou PIN.

```json
{
  "ok": true,
  "platform": "roku",
  "device_status": "registered",
  "registered": true,
  "blocked": false,
  "access": "partner",
  "days_remaining": null,
  "valid_until": null,
  "credentials_available": true
}
```

`access`: `partner` | `activated` | `trial`. `credentials_available` só indica que há playlist no servidor.

### 200 blocked

```json
{
  "ok": true,
  "platform": "roku",
  "device_status": "blocked",
  "registered": true,
  "blocked": true,
  "access": "expired",
  "days_remaining": null,
  "valid_until": null,
  "credentials_available": false
}
```

### 400 invalid

```json
{
  "ok": false,
  "platform": "roku",
  "device_status": "invalid",
  "message": "Identificador Roku inválido"
}
```

### Outros HTTP

| Status | Quando | Corpo típico |
| --- | --- | --- |
| 400 | JSON quebrado (mesmo parser do Android) | `{ "registered": false, "message": "JSON inválido" }` |
| 500 | falha interna | `{ "registered": false, "message": "Erro interno" }` |

## Android (legado, preservado)

```http
POST /api/devices/ping
{ "mac": "EE:9E:C1:11:E0:BE", "device_key": "123456" }
```

Também aceita UUID persistente no campo `mac` (fallback quando o Android não expõe hardware address). Nesse caso a API **continua** normalizando para `AA:BB:CC:DD:EE:FF` como antes, para não quebrar clientes antigos. MAC/UUID desconhecido ainda cria `device_macs` e inicia trial de 7 dias. Resposta antiga com `lists` e credenciais.

Um body com `platform: "roku"` **nunca** cai nesse fluxo.

## Testes

```bash
npm test
npm run typecheck
```

## Resultado do POST real (homologação)

Identificador de teste (não é aparelho de cliente): `slimplayhomologrokutest000000001`

```
POST https://slimplaypanel-git-panel-slimplay.vercel.app/api/devices/ping
→ 200 {"ok":true,"platform":"roku","device_status":"unknown",...,"credentials_available":false}
```

Nenhuma linha `roku:` foi criada no banco. Produção (`slimplaypanel.vercel.app`) permanece no commit anterior e ainda não tem este contrato.

## Deploy / rollback

Preview: push da branch `panel` (não promover Production). Rollback: reverter o deploy Preview. Sem migration, o banco não muda por causa do ping Roku.
