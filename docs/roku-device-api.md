# Slim Play — Roku: identidade determinística

MAC virtual e Device Key são **derivados** do `GetChannelClientId()`, não gerados aleatoriamente. Desinstalar, reinstalar ou atualizar o canal não troca os códigos e não cria cadastro no ping.

## Funções

`deriveDisplayMac(platform, platformDeviceId)` e `deriveDeviceKey(platform, platformDeviceId)` em `src/lib/roku-codes.ts`.

- HMAC-SHA256 v1, com chaves de domínio distintas (`slimplay.v1.display-mac` e `slimplay.v1.device-key`).
- Entrada canônica: plataforma `roku` + 32 caracteres minúsculos (hífens de UUID, se vierem, são removidos).
- MAC: 6 bytes, bit unicast + locally administered, formato `XX:XX:XX:XX:XX:XX`.
- Device Key: seis dígitos, zeros à esquerda preservados. **Não** é único no banco e **não** autentica.

Identidade interna permanece `roku:<id>`. Os códigos visíveis não substituem essa PK.

Domínio HMAC **v1 é congelado**. Trocar a fórmula mudaria todos os códigos nas TVs.

## Diagnóstico do painel

O site **não** autentica com MAC + Device Key. Admin adiciona `lists` ligadas a `device_macs.mac_address`. No Roku isso é a chave interna; o MAC virtual é resolvido para ela depois do cadastro (ou pelo recálculo determinístico das linhas `roku:`).

Quem conhece só MAC + Device Key **não** recebe playlist. Ações sensíveis exigem login na TV (código de parceria + usuário/senha) ou sessão HMAC.

## Sideload vs canal publicado

`GetChannelClientId()` é por canal. Sideload e canal da loja costumam ser IDs **diferentes** → códigos e PK diferentes. Não há migração automática. Se o mesmo aparelho mudar de ID ao publicar, o suporte religa a lista no cadastro autorizado (a linha antiga permanece; trial/licença dela não são copiados). Alias `old → new` pode ser adicionado depois, sem apagar Android.

## Contratos

Preview: `https://slimplaypanel-git-panel-slimplay.vercel.app`  
Produção: `https://slimplaypanel.vercel.app` (não promover automaticamente)  
Banco compartilhado. `ROKU_WRITES_ENABLED` permanece `false` no Preview.

### `POST /api/devices/ping`

Sem autenticação. Sem INSERT. Sem trial. Sem playlist.

```json
{
  "platform": "roku",
  "platform_device_id": "abcdefghijklmnopqrstuvwxyz123456",
  "device_model": "Roku Ultra",
  "app_version": "1.0.0"
}
```

**200 desconhecido**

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
  "credentials_available": false,
  "display_mac": "46:99:AF:03:2D:61",
  "device_key": "826310",
  "message": "Aparelho ainda não cadastrado."
}
```

`display_mac` e `device_key` são públicos e estáveis. Resposta Android **não** ganha esses campos.

### `POST /api/devices/roku/register`

Login **na TV**: `code` + `username` + `password`. Só grava se `ROKU_WRITES_ENABLED=true`.

Localiza ou cria **um** `device_macs` com PK `roku:<id>`. Não altera `created_at`, `expires_at` nem `is_activated` se a linha já existe. Colisão de `display_mac` com outro cadastro → **409**.

| HTTP | Quando |
| --- | --- |
| 200 | cadastrado; códigos derivados + `session_token` |
| 400 | JSON/id inválido |
| 401 | código/user/senha/DNS inválidos |
| 403 | `limit_reached` |
| 409 | colisão de MAC virtual |
| 429 | > 8 tentativas / 15 min |
| 503 | escrita desligada |

### `POST /api/devices/roku/identity`

`Authorization: Bearer <session_token>`. Códigos derivados de novo (iguais ao ping). Sem playlist, sem novo token.

## Abuso

- Ping Roku: só `SELECT` + hash. Não cria linha.
- Register: credencial de parceiro, limite, rate limit, env de escrita.
- MAC virtual unique em `roku_devices`; trigger contra MAC Android.
- Device Key de 6 dígitos não é senha.

## Deploy / rollback

1. `npm test` e `npm run typecheck`
2. Preview sem `ROKU_WRITES_ENABLED` — ping já mostra códigos; register 503
3. Não promover Production automaticamente
4. Rollback: revert do deploy. Tabela `roku_devices` vazia não afeta Android
