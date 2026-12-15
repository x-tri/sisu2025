# Passei no SISU para Android

Este é o app Android nativo, em Kotlin e Jetpack Compose. Ele é a tradução tela por tela do app iOS (`ios/XTRISISU`). Usa a mesma API (`https://xtrisisu.com/api`) e as mesmas regras de média e de veredito, e `ParityTest.kt` repete as verificações do `selfCheck` do iOS.

- **applicationId:** `com.xtri.sisu`, o mesmo do iOS. Não muda depois da primeira publicação.
- **minSdk 26** (Android 8). **targetSdk 36** (Android 16, exigido pela Play para apps novos), **compileSdk 37.2** (exigido pelas bibliotecas AndroidX atuais).
- **Toolchain:** AGP 9.5.3, Kotlin 2.5.0 (Compose compiler), Gradle 9.6.0 pelo wrapper, JDK 21.

## Ambiente (Mac mini)

```bash
brew install openjdk@21
brew install --cask android-commandlinetools
export JAVA_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home
sdkmanager --sdk_root=$HOME/Library/Android/sdk --licenses
sdkmanager --sdk_root=$HOME/Library/Android/sdk "platform-tools" "platforms;android-37.2" "build-tools;37.0.0" "emulator" "system-images;android-36;google_apis_playstore;arm64-v8a"
echo "sdk.dir=$HOME/Library/Android/sdk" > android/local.properties
```

## Compilar

```bash
cd android
./gradlew testDebugUnitTest   # testes de paridade com o iOS
./gradlew assembleDebug       # APK de teste: app/build/outputs/apk/debug/
./gradlew bundleRelease       # AAB para a Play: app/build/outputs/bundle/release/
```

## Assinatura (chave de upload)

A Play usa o **Play App Signing**: o Google guarda a chave do app, e nós assinamos cada envio com uma chave de upload. Se a chave de upload se perder, dá para pedir a troca na Play Console, mas é bom não perder.

**Chave atual (criada em 2026-12-15):** `/Users/boss/keys/xtri-sisu-upload.jks`, alias `upload`. A senha está em `/Users/boss/keys/xtri-sisu-upload-password.txt` (fora do git, modo 600) e no Keychain do macOS (serviço `xtri-sisu-upload-key`, conta `upload`). O `android/keystore.properties` já aponta para essa chave e também é ignorado pelo git. Procedimento completo em `directives/android_play_release.md`.

```bash
keytool -genkeypair -v -keystore ~/keys/xtri-sisu-upload.jks -alias upload -keyalg RSA -keysize 4096 -validity 10000
```

Crie `android/keystore.properties`, que fica fora do git:

```properties
storeFile=/Users/boss/keys/xtri-sisu-upload.jks
storePassword=...
keyAlias=upload
keyPassword=...
```

Sem esse arquivo, `bundleRelease` gera um AAB sem assinatura, que a Play recusa.

## Push (FCM)

1. No [console do Firebase](https://console.firebase.google.com), crie um projeto e adicione um app Android com o pacote `com.xtri.sisu`.
2. Baixe o `google-services.json` para `android/app/`. Ele fica fora do git. Sem ele, o app compila e funciona, mas sem push.
3. Em Configurações do projeto → Contas de serviço, gere uma chave privada (JSON). Coloque esse JSON, cru ou em base64, na variável `FCM_SERVICE_ACCOUNT` do site no Coolify.
4. Aplique a migração `supabase/migrations/20261215000000_push_devices_android.sql`. Ela cria a coluna `platform` e aceita tokens FCM. O app iOS 1.1 continua funcionando, porque um envio sem plataforma conta como iOS.

As rotas `/api/push/cut-changes` e `/api/push/broadcast` enviam pelo APNs, pelo FCM ou pelos dois, conforme o que estiver configurado.

## Checklist da Google Play Console

- [ ] Conta ativa e identidade verificada. Uma conta pessoal criada depois de 13/11/2023 precisa de um teste fechado com 12 testadores por 14 dias seguidos antes da produção.
- [ ] Criar o app: nome "Passei no SISU", idioma pt-BR, app gratuito.
- [ ] Ficha da loja: descrição curta (até 80 caracteres) e completa, ícone 512×512 (`play/icon-512.png`), imagem de destaque 1024×500, pelo menos 2 capturas de tela do celular.
- [ ] Política de privacidade: https://xtrisisu.com/politica-de-privacidade (incluir o Android e o FCM no texto).
- [ ] Segurança dos dados. O app coleta o ID do aparelho (token FCM) e os cursos acompanhados, só para notificações; nada é compartilhado. As notas ficam só no aparelho. Os dados vão criptografados (HTTPS), e o aluno pode apagar desligando os avisos.
- [ ] Classificação de conteúdo (questionário IARC): app educacional, sem conteúdo sensível.
- [ ] Público-alvo: 13 anos ou mais (vestibulandos). Não é um app para crianças.
- [ ] Anúncios: não tem.
- [ ] Acesso ao app: não precisa de login.
- [ ] Enviar o AAB para o teste interno, depois para o teste fechado ou a produção.
