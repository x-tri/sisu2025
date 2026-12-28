# Publicação Android / Google Play — XTRI SISU

## Estado em 2026-12-15

- App: `Passei no SISU: nota de corte`, pacote `com.xtri.sisu`, Kotlin/Jetpack Compose.
- Conta pessoal da Play Console criada e verificada (conta "xandão", ID `7011933843771162273`).
- App criado na Play Console em 2026-12-15 (app ID `4972976736514267765`): `Passei no SISU: nota de corte`, pacote `com.xtri.sisu`, idioma padrão `pt-BR`, gratuito, tipo App, categoria **Educação**. Contato da ficha: `contato@xtri.online` e `https://xtrisisu.com`.
- Versão do projeto: `versionName = "1.1"`, `versionCode = 2`. A correção principal foi separar o JSON de `/api/stats` (camelCase) do JSON snake_case usado nos demais endpoints em `android/app/src/main/java/com/xtri/sisu/Api.kt`; teste adicionado em `ParityTest.kt`.
- `./gradlew testDebugUnitTest` e `./gradlew bundleRelease` passaram. AAB assinado gerado em `android/app/build/outputs/bundle/release/app-release.aab`.
- App Content concluído (11/11 tarefas): privacidade, acesso, anúncios, classificação IARC, público-alvo, segurança dos dados, Advertising ID, governamental, financeiro e saúde. App Content e ficha da loja enviados juntos para revisão em 2026-12-15 (13 mudanças).
- Ficha preenchida: descrições pt-BR, ícone 512×512, feature graphic 1024×500 e 5 capturas Android 1080×2400 em `android/play/`. O texto da ficha está em `android/play/store-listing-pt-BR.md`.
- Faixa **Closed testing - Alpha** ativa com a release `1 (1.1)` **em revisão**, somente com o `versionCode 2`, 1 país/região (Brasil) e a lista de e-mails `Testadores XTRI SISU 2026`. Dos 16 e-mails enviados, a Play rejeitou 2; restaram 14 válidos.
- A política de privacidade em `web/app/politica-de-privacidade/page.tsx` foi atualizada para incluir Android/FCM no repositório (commit `23fedd9`) e publicada em produção em 2026-12-15 via Redeploy do `sisu-frontend` no Coolify (commit `4f6ddc4`). `https://xtrisisu.com/politica-de-privacidade` já mostra “iPhone e Android”, Firebase Cloud Messaging e a data 15/12/2026.
- Paridade com iOS 1.1 ainda não foi portada; o build atual serve para iniciar o teste fechado.

## Ambiente e build

```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home
export PATH="$JAVA_HOME/bin:$PATH"
cd android
./gradlew testDebugUnitTest
./gradlew bundleRelease
```

O AAB sai em `android/app/build/outputs/bundle/release/app-release.aab`.

**A cada novo envio à Play, incrementar `versionCode`** em `android/app/build.gradle.kts`. Reutilizar o mesmo `versionCode` é rejeitado pela Console. O `versionName` só precisa mudar quando houver uma versão de produto nova.

## Chave de upload (Play App Signing)

Criada em 2026-12-15:
- Keystore: `/Users/boss/keys/xtri-sisu-upload.jks` (PKCS12, alias `upload`, RSA 4096, validade 10.000 dias).
- Senha: arquivo `/Users/boss/keys/xtri-sisu-upload-password.txt` (modo 600, fora do repo) e Keychain do macOS, serviço `xtri-sisu-upload-key`, conta `upload`.
- Configuração local usada pelo Gradle: `android/keystore.properties` (modo 600, ignorado pelo git).
- Status do certificado: `CN=XTRI SISU, OU=Mobile, O=XTRI, L=Fortaleza, ST=Ceara, C=BR`.

**Nunca commitar** o `.jks`, o `keystore.properties` ou o arquivo de senha. Fazer backup dos dois arquivos em local seguro fora do Mac (a senha também está no Keychain). Se a chave de upload se perder, é possível solicitar troca na Play Console, mas o processo atrasa a publicação.

Para ler a senha no Keychain:

```bash
security find-generic-password -s xtri-sisu-upload-key -a upload -w
```

Verificar o AAB:

```bash
jarsigner -verify -verbose -certs android/app/build/outputs/bundle/release/app-release.aab
```

## Regra de teste fechado

Conta **pessoal** criada depois de 13/11/2023 precisa de teste fechado com **pelo menos 12 testadores inscritos continuamente por 14 dias** antes de solicitar acesso à produção. O relógio conta a partir da inscrição dos testadores; eles precisam aceitar o convite e continuar inscritos. Enviar um AAB atualizado no mesmo teste fechado normalmente não zera a contagem, mas confirmar o progresso na própria Play Console.

Fonte oficial: https://support.google.com/googleplay/android-developer/answer/14151465

## Checklist da Play Console

1. Criar o app com o pacote `com.xtri.sisu`, nome `Passei no SISU: nota de corte`, idioma padrão `pt-BR`, gratuito, categoria educacional.
2. Subir o primeiro AAB (`versionCode 1`) na faixa de **teste fechado** assim que a conta estiver pronta, antes de terminar a paridade.
3. Inscrever pelo menos 12 testadores na faixa de teste fechado (feito: lista `Testadores XTRI SISU 2026`, 14 e-mails válidos).
4. Ficha da loja (feito em 2026-12-15):
   - descrição curta (até 80 caracteres) e completa;
   - ícone 512×512: `android/play/icon-512.png`;
   - imagem de destaque 1024×500;
   - pelo menos 2 capturas de tela de celular.
5. Política de privacidade: `https://xtrisisu.com/politica-de-privacidade` — já menciona Android e FCM.
6. Segurança dos dados: informar token FCM e cursos acompanhados no Android, coletados apenas para notificações; as notas ficam somente no aparelho. Dados trafegam via HTTPS. O aluno pode desligar os avisos.
7. Classificação de conteúdo (IARC): app educacional, sem conteúdo sensível.
8. Público-alvo: 13 anos ou mais; não é app infantil.
9. Anúncios: não.
10. Acesso ao app: não exige login.
11. Cumpridos os 12 testadores/14 dias, solicitar acesso à produção e publicar a versão final.

### Próximos passos obrigatórios

1. A release `1 (1.1)` da faixa Closed testing - Alpha já foi aprovada e está **disponível para testadores selecionados** desde 2026-12-15 às 14:32 (1 version code, Brasil). Confirmar periodicamente se novos convites precisam ser reenviados.
2. Confirmar que pelo menos 12 dos 14 testadores válidos aceitaram o opt-in e permanecem inscritos por 14 dias corridos. Em 2026-12-16 o contador estava em **0 opt-in**.
3. Ao fim do período, solicitar acesso à produção na Play Console.
4. Backend/FCM: migração aplicada, `FCM_SERVICE_ACCOUNT` configurado no Coolify e push de teste entregue com sucesso a um emulador Android com Play Services (2026-12-16).

## Convidando testadores

- O link de participação só deve ser usado depois que a release está publicada na faixa de teste fechado. Na Play Console, copie-o em `Testers` → `How testers join your test` → `Copy link` (Android) ou use os links diretos:
  - opt-in: `https://play.google.com/apps/testing/com.xtri.sisu`
  - app: `https://play.google.com/store/apps/details?id=com.xtri.sisu`
- Enviar o convite pelo Hostinger Mail conectado à conta `contato@xtri.online` (`https://mail.hostinger.com/`), com os testadores em **Cco** para não expor os endereços:
  - assunto sugerido: `Convite para testar o Passei no SISU no Android`;
  - texto: explicar que o app é gratuito, informar que a inscrição exige a mesma conta Google, mandar aceitar o link de opt-in, instalar o app pela Play Store, manter o app instalado por pelo menos 14 dias e avisar que o teste ajuda a validar o app antes do lançamento;
  - assinatura `Equipe XTRI`.
- Em 2026-12-16 o convite foi enviado aos 14 e-mails válidos da lista `Testadores XTRI SISU 2026` (Hostinger Mail mostrou "Mensagem enviada com sucesso"). A lista da Play foi obtida por `Edit email list Testadores XTRI SISU 2026`; enviar em Cco e não commitar endereços de terceiros.
- Acompanhar o contador em Play Console → app → Dashboard → Production: "testers opted-in" e "closed test with at least 12 testers for at least 14 days". Apenas estar na lista não conta; é preciso opt-in e manter o app instalado.

## FCM / servidor

- Migração `supabase/migrations/20261215000000_push_devices_android.sql` aplicada no Supabase (coluna `platform`, constraints de token APNs/FCM). Confirme com consulta em `push_devices` usando `platform=android`.
- No Coolify, a variável `FCM_SERVICE_ACCOUNT` guarda o service account JSON do Firebase em base64 (`is_runtime=true`). O arquivo local usado fica em `/Volumes/1TB/chaves/firebase-passei-no-sisu.jso` (project `passei-no-sisu`), fora do git. Faça redeploy depois de alterar a env.
- Atenção: o Postgres limita repetição de regex a 255. A constraint FCM deve ser `^[A-Za-z0-9_:-]{100,255}$` (não `{100,1024}`); o mesmo limite está em `web/lib/push-validation.ts`. Tokens FCM atuais têm ~140–180 caracteres.
- Teste sem imprimir segredos: gere um access token OAuth com o service account (scope `https://www.googleapis.com/auth/firebase.messaging`); um `POST` a `messages:send` com token inválido deve responder 400 `INVALID_ARGUMENT` (credencial/API OK). Para o teste ponta a ponta, registre um token via `POST /api/push/devices` com `platform: "android"`, faça `POST /api/push/broadcast` e confira a notificação no aparelho/emulador.
- No emulador com imagem Google APIs Play Store, conceda `POST_NOTIFICATIONS` e ative "Avisos do SISU" na home; o token fica em `shared_prefs/push.xml` (`run-as com.xtri.sisu`). O broadcast de teste de 2026-12-16 retornou `{"devices":1,"sent":1,"failed":0,"removed":0}` e a notificação apareceu com o texto correto.
- `android/app/google-services.json` existe localmente e está fora do git.

## Paridade pendente com iOS 1.1

Pode ser enviada durante o teste fechado, com `versionCode` incrementado:

1. Seletor de modalidade no resultado (hoje usa ampla); arquivo `android/app/src/main/java/com/xtri/sisu/ResultScreen.kt`.
2. Rótulos parcial/final/histórico e proveniência no modelo; arquivo `android/app/src/main/java/com/xtri/sisu/Api.kt`.
3. Paginação/“carregar mais” na busca; arquivo `android/app/src/main/java/com/xtri/sisu/CourseStep.kt`.
4. Nota zero explícita nas cinco provas; arquivo `android/app/src/main/java/com/xtri/sisu/Scores.kt`.
5. Modo escuro; arquivo `android/app/src/main/java/com/xtri/sisu/Theme.kt`.
6. Mais testes de paridade; arquivo `android/app/src/test/java/com/xtri/sisu/ParityTest.kt`.

## Site e identificador

`xtrisisu.com` já existe e serve para a política de privacidade e o site do produto. Ele não substitui a criação do app na Play Console. O identificador técnico do aplicativo é o `applicationId` `com.xtri.sisu`, já configurado no projeto e permanente depois da primeira publicação.


## Conversão para conta de organização (2026-12-22)

- Objetivo: usar CNPJ `42.535.768/0001-00` e DUNS `822071512` para converter a conta Play pessoal em organização e liberar a publicação em produção sem depender do teste fechado de 12 testadores/14 dias.
- Razão social/DUNS confirmados no fluxo: **XTRI: SIMULADOS E MENTORIA ENEM LTDA**, endereço Av. Senador Salgado Filho, 3000, Andar 4, Lagoa Nova, Natal/RN, 59078-000. Tipo: empresa; porte: 1–10 funcionários.
- Fluxo já avançado: `Change account type` → criar payments profile organizacional → verificar DUNS → dados da organização → contatos (email de organização e telefone verificados) → dados públicos do desenvolvedor.
- Estado em 2026-12-22: conversão **aprovada**; a conta agora aparece como **Organization** no Play Console. A faixa Production foi ativada e a release `2 (1.1)` (versionCode 2, Brasil, notas em pt-BR) foi submetida em **Changes in review** (Production + países). A revisão do Google pode levar até 7 dias; acompanhar o Publishing overview e, após aprovação, fazer o rollout para todos os usuários.
- Depois da aprovação do Google, conferir no Dashboard se o requisito de 12 testadores/14 dias sumiu. Se não sumir, decidir com o usuário entre criar conta de organização separada e transferir o app ou concluir o teste fechado (14 testadores já cadastrados; 0 opt-in em 2026-12-16).
- Fontes: https://support.google.com/googleplay/android-developer/answer/16260648?hl=en e https://support.google.com/googleplay/android-developer/answer/14151465?hl=en
