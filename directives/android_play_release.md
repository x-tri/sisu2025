# Publicação Android / Google Play — XTRI SISU

## Estado em 2026-12-15

- App: `Passei no SISU: nota de corte`, pacote `com.xtri.sisu`, Kotlin/Jetpack Compose.
- Versão atual do projeto: `versionName = "1.1"`, `versionCode = 1`.
- Testes unitários executados com sucesso: `./gradlew testDebugUnitTest` (JDK 21).
- AAB assinado gerado em `android/app/build/outputs/bundle/release/app-release.aab`.
- Conta pessoal da Play Console criada e verificada (conta "xandão", ID `7011933843771162273`).
- App criado na Play Console em 2026-12-15: `Passei no SISU: nota de corte`, pacote `com.xtri.sisu`, idioma padrão `pt-BR`, gratuito, tipo App.
- AAB `1.1 (versionCode 1)` enviado e aceito na faixa **Closed testing - Alpha** como rascunho de release em 2026-12-15.
- O release ainda não foi salvo/liberado: a Console aponta pendências de configuração do app (política de privacidade, detalhes de acesso, anúncios, classificação de conteúdo, público-alvo, segurança dos dados, apps governamentais, recursos financeiros, declaração de saúde, descrição completa, países e testadores).
- Nenhum testador inscrito ainda. São necessários pelo menos 12 testadores por 14 dias.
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
3. Inscrever pelo menos 12 testadores na faixa de teste fechado (pendente: o dono da conta precisa fornecer os e-mails ou um Google Group).
4. Ficha da loja (pendente: imagem de destaque e capturas de tela Android):
   - descrição curta (até 80 caracteres) e completa;
   - ícone 512×512: `android/play/icon-512.png`;
   - imagem de destaque 1024×500;
   - pelo menos 2 capturas de tela de celular.
5. Política de privacidade: `https://xtrisisu.com/politica-de-privacidade` — precisa mencionar Android e FCM (hoje o texto ainda fala só iOS).
6. Segurança dos dados: informar token FCM e cursos acompanhados no Android, coletados apenas para notificações; as notas ficam somente no aparelho. Dados trafegam via HTTPS. O aluno pode desligar os avisos.
7. Classificação de conteúdo (IARC): app educacional, sem conteúdo sensível.
8. Público-alvo: 13 anos ou mais; não é app infantil.
9. Anúncios: não.
10. Acesso ao app: não exige login.
11. Cumpridos os 12 testadores/14 dias, solicitar acesso à produção e publicar a versão final.

### Pendências imediatas antes de salvar o release

1. Política de privacidade: http://xtrisisu.com/politica-de-privacidade (atualizar Android/FCM).
2. Preencher as declarações do app no menu "Finish setting up your app" (Ads, Content rating, Target audience, Data safety, Government apps, Financial features, Health, Sign in details).
3. Preencher descrição curta e completa na ficha da loja.
4. Selecionar países/regiões da faixa Closed testing - Alpha (Brasil).
5. Adicionar pelo menos 12 testadores.

## FCM / servidor

- Aplique `supabase/migrations/20261215000000_push_devices_android.sql` no Supabase.
- Configure `FCM_SERVICE_ACCOUNT` no Coolify (JSON cru ou base64) e faça redeploy do backend.
- Teste uma notificação em aparelho Android real.
- `android/app/google-services.json` já existe localmente e está fora do git.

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
