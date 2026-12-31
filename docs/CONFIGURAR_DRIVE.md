# Anexos grandes no Google Drive — o que depende de você

O Caderno Digital já está pronto: arquivo pequeno (até ~700 KB) fica
na nota; arquivo grande, de qualquer tipo, vai para a pasta
**"Caderno Digital - Anexos"** no seu Google Drive, e a nota guarda só
a referência. PDF abre dentro da nota, venha ele da nota, do aparelho
ou do Drive.

Para o envio ao Drive funcionar, falta ligar **uma vez** no projeto
Google da ponte (`ponte-cadernos`), que é a mesma conta dos outros
cadernos:

1. Abra https://console.cloud.google.com e escolha o projeto
   **ponte-cadernos** (o mesmo da ponte entre cadernos).
2. Menu **APIs e serviços → Biblioteca**, procure **Google Drive API**
   e clique em **Ativar**.
3. Menu **APIs e serviços → Tela de permissão OAuth**: se pedir,
   adicione o escopo `.../auth/drive.file` (é a permissão mínima:
   o aplicativo só enxerga os arquivos que ele mesmo criou).
   Se o app estiver em modo de teste, confirme que o seu e-mail está
   na lista de usuários de teste.
4. Nada mais: o endereço da página
   (`wacacio2020-crypto.github.io`) já está autorizado para o login
   da ponte, e é esse mesmo login que o Drive usa.

Na primeira vez que anexar um arquivo grande, o Google abre a
janelinha para você escolher a conta e aceitar a permissão do Drive.
Depois disso, dentro da mesma sessão, os próximos vão direto.

Se o envio falhar (sem internet, permissão negada, API desligada), o
arquivo **não se perde**: fica guardado neste aparelho como
"⏳ aguardando o Drive", com o erro exato na tela e o botão
**Enviar ao Drive** para tentar de novo.

Observação: remover um anexo da nota não apaga o arquivo do Drive —
ele continua na pasta "Caderno Digital - Anexos" para você decidir.
