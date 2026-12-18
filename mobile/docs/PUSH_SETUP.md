# Push remoto Android (app fechado)

Projeto EAS: `@pedrolucas0710/pdef-soft`  
Project ID: `35efc3bb-afba-4a99-a4bb-14551e2394a1`  
Package: `com.capsula.pdefsoft`

## O que ja esta no codigo

- Tabela `DevicePushToken` + API `POST/DELETE /api/devices/push-token`
- App registra o Expo Push Token apos login (so em APK/dev build)
- Backend envia push ao criar comentarios/solicitacoes/mencoes
- Notificacao sticky de jornada (local) continua funcionando

## Passos manuais (sua conta)

### 1) Firebase

1. Abra https://console.firebase.google.com
2. Crie projeto (ex.: `pdef-soft`)
3. Adicione app **Android** com package `com.capsula.pdefsoft`
4. Baixe `google-services.json` e coloque em `mobile/google-services.json`
5. Em Project settings → Service accounts → **Generate new private key**
6. Salve o JSON como `mobile/fcm-service-account.json` (nao versionar)

### 2) Credencial FCM no Expo

No terminal, dentro de `mobile/`:

```bash
npx eas-cli credentials
```

Escolha: Android → production (ou preview) → Google Service Account → FCM V1 → Upload `fcm-service-account.json`.

### 3) Banco (migracao)

Na raiz do monorepo:

```bash
npx prisma db push
```

### 4) Build APK

```bash
cd mobile
npx eas-cli build -p android --profile preview
```

Instale o APK no celular, faca login, aceite notificacoes.

### 5) Teste com app morto

1. Mate o app
2. No web, mencione o usuario em um comentario
3. A notificacao deve aparecer na barra do Android
