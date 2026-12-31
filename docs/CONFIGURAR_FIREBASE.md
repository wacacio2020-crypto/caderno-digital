# Ligar a sincronização (Firebase) — passo a passo

A sincronização já está programada (`sync.js`), mas desligada. Para ligar:

1. Abra https://console.firebase.google.com e clique em **Adicionar projeto**.
   Nome sugerido: `caderno-digital`. Pode recusar o Google Analytics.
2. No projeto, clique no ícone **`</>`** (Web), apelido `Caderno Digital`,
   **sem** marcar Firebase Hosting. Clique em **Registrar app**.
3. Copie os valores de `firebaseConfig` que aparecem e cole em
   `firebase-config.js`, no lugar do `null` (o formato está comentado lá).
   Esses valores não são senha e nenhum e-mail vai no código.
4. Menu **Authentication → Começar → Google → Ativar** e salvar.
5. Em **Authentication → Configurações → Domínios autorizados**, adicione
   `wacacio2020-crypto.github.io`.
6. Menu **Firestore Database → Criar banco de dados → modo de produção**.
7. Na aba **Regras** do Firestore, cole e publique:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /usuarios/{uid}/{documento=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

8. Abra o Caderno Digital e toque em **☁ Sincronizar**. Entre com o Google.
   Faça o mesmo no outro aparelho: as notas se juntam (vale a edição mais
   recente de cada nota; nada é apagado do outro lado na mescla).

Enquanto isso não for feito, o caderno funciona normalmente só neste
aparelho, com backup em JSON.
