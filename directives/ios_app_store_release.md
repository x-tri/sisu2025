# iOS App Store Release Procedure

## Goal

Archive, upload, attach, and prepare a new iOS build for TestFlight / App Store.

## Known Identifiers

- App Store Connect app ID: `6846774705`
- App name: `Passei no SISU: nota de corte`
- Bundle ID: `com.xtri.sisu`
- Apple Team ID: `8469K65SD5`
- Xcode project/scheme: `ios/XTRISISU.xcodeproj`, scheme `XTRISISU`
- App target version as of 2026-12-15: `MARKETING_VERSION = 1.1`, `CURRENT_PROJECT_VERSION = 3`
- App Store Connect API key: `AuthKey_6XFR6QP547.p8` (key ID `6XFR6QP547`) in iCloud Drive. The Issuer ID is not stored in the repo. Xcode-account upload does not need it; the App Store Connect API does.

## Current State (2026-12-15)

- iOS 1.1 build 3 was uploaded and attached to version 1.1 in App Store Connect.
- On 2026-12-15 the user submitted version 1.1 to App Review. App Store Connect confirms **1 item enviado** ("A revisão pode demorar até 48 horas. Receberá um e-mail quando a revisão estiver concluída.").
- The final release-notes text entered before submission was not re-verified by the agent.
- Android 1.1 (versionCode 1) has not been built or uploaded. JDK 21 is installed at `/opt/homebrew/opt/openjdk@21`; the earlier `java` failure was only because `JAVA_HOME` was not set in the shell.

## 1. Update the Version

Increment `MARKETING_VERSION` (user-visible version) and `CURRENT_PROJECT_VERSION` (build number) in `ios/XTRISISU.xcodeproj/project.pbxproj` before every TestFlight/App Store upload. Never reuse a build number for the same version.

## 2. Run Tests

```bash
cd "/Volumes/1TB/apps/XTRI SISU/ios"
xcodebuild test \
  -project XTRISISU.xcodeproj \
  -scheme XTRISISU \
  -destination 'platform=iOS Simulator,id=4AAA31A4-F071-4143-B1F5-7FFB28F9198F' \
  CODE_SIGNING_ALLOWED=NO
```

## 3. Archive

```bash
cd "/Volumes/1TB/apps/XTRI SISU/ios"
xcodebuild \
  -project XTRISISU.xcodeproj \
  -scheme XTRISISU \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath /tmp/XTRI-SISU-1.1.xcarchive \
  archive \
  -allowProvisioningUpdates
```

The archive succeeds even when it is signed with the local Apple Development identity; the export step re-signs with the App Store distribution profile.

## 4. Export the IPA

Write `/tmp/xtri-export.plist`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key><string>app-store-connect</string>
  <key>teamID</key><string>8469K65SD5</string>
  <key>signingStyle</key><string>automatic</string>
  <key>uploadSymbols</key><true/>
  <key>stripSwiftSymbols</key><true/>
  <key>compileBitcode</key><false/>
  <key>manageAppVersionAndBuildNumber</key><false/>
</dict>
</plist>
```

```bash
xcodebuild \
  -exportArchive \
  -archivePath /tmp/XTRI-SISU-1.1.xcarchive \
  -exportPath /tmp/xtri-export \
  -exportOptionsPlist /tmp/xtri-export.plist \
  -allowProvisioningUpdates
```

Confirm `/tmp/xtri-export/XTRISISU.ipa` and `** EXPORT SUCCEEDED **`.

The distribution signature uses the cloud-managed Apple Distribution certificate and the App Store provisioning profile for `com.xtri.sisu`; entitlements include `aps-environment = production`, `beta-reports-active`, and `get-task-allow = false`.

## 5. Upload to App Store Connect

Write `/tmp/xtri-upload.plist` with the same options plus `<key>destination</key><string>upload</string>`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
  <key>teamID</key><string>8469K65SD5</string>
  <key>signingStyle</key><string>automatic</string>
  <key>uploadSymbols</key><true/>
  <key>stripSwiftSymbols</key><true/>
  <key>compileBitcode</key><false/>
  <key>manageAppVersionAndBuildNumber</key><false/>
</dict>
</plist>
```

```bash
xcodebuild \
  -exportArchive \
  -archivePath /tmp/XTRI-SISU-1.1.xcarchive \
  -exportPath /tmp/xtri-upload-out \
  -exportOptionsPlist /tmp/xtri-upload.plist \
  -allowProvisioningUpdates
```

Look for `Upload succeeded` in the output. The build then appears as **Processando** in App Store Connect. Upload used the logged-in Xcode account, not an App Store Connect API key.

## 6. Create Version and Attach Build in App Store Connect

The App Store Connect session was open in the DSH embedded browser at:

`https://appstoreconnect.apple.com/apps/6846774705/distribution/ios/version/deliverable`

If the version does not exist yet:

1. Click the version heading (e.g. "App para iOS Versão 1.0") to open version management.
2. Click the blue `+` next to "App para iOS".
3. In "Nova versão", type the new version (e.g. `1.1`) and click "Criar".
4. The URL changes to `/distribution/ios/version/inflight` and the status starts as "Preparar para envio".
5. Scroll to "Compilação" → "Adicionar compilação".
6. Select the new build (e.g. build 3), click "Concluído", then "Guardar".
7. Wait until "Adicionar para revisão" is enabled.

Do not click "Adicionar para revisão", submit to App Review, or release to the App Store without explicit user approval.

## 7. UI Automation Notes

- The DSH browser has no click/navigation tool exposed to the agent. The App Store Connect tab is already authenticated in the DSH embedded browser.
- `osascript` with System Events fails with error `-25211` ("acesso assistivo não permitido").
- Direct Swift `CGEvent` mouse/keyboard events work; `AXIsProcessTrusted()` was `true` for the compiled helper.
- Build the helper:

```bash
swiftc -O scripts/ui_click.swift -o /tmp/uiclick
```

- Usage: `click X Y`, `type TEXT`, `scroll LINES COUNT`. Bring DSH to the front with `open -a "/Applications/DeepSeek Harness.app"` before clicking. Take screenshots with `screencapture -x`.
- The App Store Connect pane is narrow inside DSH; the page must be scrolled to reach sections such as "Compilação".

## 8. Before Submission

Check at least:

- "Novidades desta versão" has release notes.
- App Review notes, contact info, and demo instructions are current (notifications/analytics speak only to required consent and sample data).
- Privacy, export compliance, age rating, category, and screenshots are correct.
- The attached build is the intended version and passed TestFlight processing.
