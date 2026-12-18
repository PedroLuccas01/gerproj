# PDEF Soft � App Mobile Android

App Android integrado ao mesmo backend/banco do sistema web.

## Pacote 1 (atual)

- Estrutura do app
- Login com o mesmo usu�rio/senha do web (token Bearer)
- Sess�o + permiss�es (gest�o / admin)
- Menu lateral espelhando o web
- Cliente HTTP apontando para as APIs existentes

## Rodar

```bash
cd mobile
cp .env.example .env
npm start
```

Defina `EXPO_PUBLIC_API_URL` para o ambiente desejado (produ��o ou m�quina local com IP da rede).

## Backend

O login retorna `token` JWT. O app envia `Authorization: Bearer <token>` nas APIs. Cookies do web continuam funcionando normalmente.
