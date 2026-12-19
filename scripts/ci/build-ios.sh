#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "${ROOT_DIR}"
mkdir -p release/mobile build/ios

PROJECT="ios/App/App.xcodeproj"
SCHEME="App"
BUNDLE_ID="com.mywardrobe.studio"

if [[ -z "${IOS_CERTIFICATE_BASE64:-}" || -z "${IOS_PROVISIONING_PROFILE_BASE64:-}" || -z "${IOS_TEAM_ID:-}" ]]; then
  echo "未配置 Apple 签名凭据，将只构建 iOS 模拟器版本；它不能安装到真实 iPhone。"
  xcodebuild \
    -project "${PROJECT}" \
    -scheme "${SCHEME}" \
    -configuration Debug \
    -sdk iphonesimulator \
    -derivedDataPath build/ios/simulator \
    CODE_SIGNING_ALLOWED=NO \
    build
  APP_PATH="$(find build/ios/simulator/Build/Products -maxdepth 3 -name 'App.app' -type d | head -n 1)"
  if [[ -z "${APP_PATH}" ]]; then
    echo "未找到模拟器 App 构建产物" >&2
    exit 1
  fi
  ditto -c -k --sequesterRsrc --keepParent "${APP_PATH}" \
    "release/mobile/我的衣柜-1.0.0-iOS-Simulator.zip"
  exit 0
fi

KEYCHAIN_PATH="${RUNNER_TEMP:-/tmp}/wardrobe-signing.keychain-db"
KEYCHAIN_PASSWORD="$(openssl rand -hex 24)"
CERT_PATH="${RUNNER_TEMP:-/tmp}/wardrobe-distribution.p12"
PROFILE_PATH="${RUNNER_TEMP:-/tmp}/wardrobe.mobileprovision"

printf '%s' "${IOS_CERTIFICATE_BASE64}" | base64 --decode > "${CERT_PATH}"
printf '%s' "${IOS_PROVISIONING_PROFILE_BASE64}" | base64 --decode > "${PROFILE_PATH}"

security create-keychain -p "${KEYCHAIN_PASSWORD}" "${KEYCHAIN_PATH}"
security set-keychain-settings -lut 21600 "${KEYCHAIN_PATH}"
security unlock-keychain -p "${KEYCHAIN_PASSWORD}" "${KEYCHAIN_PATH}"
security import "${CERT_PATH}" -P "${IOS_CERTIFICATE_PASSWORD}" -A -t cert -f pkcs12 -k "${KEYCHAIN_PATH}"
security set-key-partition-list -S apple-tool:,apple: -k "${KEYCHAIN_PASSWORD}" "${KEYCHAIN_PATH}" >/dev/null

mkdir -p "${HOME}/Library/MobileDevice/Provisioning Profiles"
PROFILE_UUID="$(security cms -D -i "${PROFILE_PATH}" | plutil -extract UUID raw -o - -)"
cp "${PROFILE_PATH}" "${HOME}/Library/MobileDevice/Provisioning Profiles/${PROFILE_UUID}.mobileprovision"

ARCHIVE_PATH="${ROOT_DIR}/build/ios/App.xcarchive"
EXPORT_DIR="${ROOT_DIR}/build/ios/export"
EXPORT_PLIST="${ROOT_DIR}/build/ios/ExportOptions.plist"
EXPORT_METHOD="${IOS_EXPORT_METHOD:-app-store-connect}"

xcodebuild \
  -project "${PROJECT}" \
  -scheme "${SCHEME}" \
  -configuration Release \
  -sdk iphoneos \
  -archivePath "${ARCHIVE_PATH}" \
  DEVELOPMENT_TEAM="${IOS_TEAM_ID}" \
  CODE_SIGN_STYLE=Manual \
  PROVISIONING_PROFILE_SPECIFIER="${IOS_PROVISIONING_PROFILE_NAME}" \
  archive

cat > "${EXPORT_PLIST}" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key>
  <string>${EXPORT_METHOD}</string>
  <key>teamID</key>
  <string>${IOS_TEAM_ID}</string>
  <key>signingStyle</key>
  <string>manual</string>
  <key>stripSwiftSymbols</key>
  <true/>
  <key>provisioningProfiles</key>
  <dict>
    <key>${BUNDLE_ID}</key>
    <string>${IOS_PROVISIONING_PROFILE_NAME}</string>
  </dict>
</dict>
</plist>
EOF

xcodebuild -exportArchive \
  -archivePath "${ARCHIVE_PATH}" \
  -exportPath "${EXPORT_DIR}" \
  -exportOptionsPlist "${EXPORT_PLIST}"

IPA_PATH="$(find "${EXPORT_DIR}" -maxdepth 1 -name '*.ipa' | head -n 1)"
if [[ -z "${IPA_PATH}" ]]; then
  echo "未找到导出的 IPA" >&2
  exit 1
fi
cp "${IPA_PATH}" "release/mobile/我的衣柜-1.0.0-iOS.ipa"

if [[ -n "${APP_STORE_CONNECT_API_KEY_BASE64:-}" && -n "${APP_STORE_CONNECT_KEY_ID:-}" && -n "${APP_STORE_CONNECT_ISSUER_ID:-}" ]]; then
  mkdir -p "${HOME}/private_keys"
  printf '%s' "${APP_STORE_CONNECT_API_KEY_BASE64}" | base64 --decode \
    > "${HOME}/private_keys/AuthKey_${APP_STORE_CONNECT_KEY_ID}.p8"
  xcrun altool --upload-app \
    -f "release/mobile/我的衣柜-1.0.0-iOS.ipa" \
    -t ios \
    --apiKey "${APP_STORE_CONNECT_KEY_ID}" \
    --apiIssuer "${APP_STORE_CONNECT_ISSUER_ID}"
fi

