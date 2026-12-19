#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "${ROOT_DIR}"
mkdir -p release/mobile

if [[ -n "${ANDROID_KEYSTORE_BASE64:-}" ]]; then
  KEYSTORE_PATH="${ROOT_DIR}/android/app/mywardrobe-release.jks"
  printf '%s' "${ANDROID_KEYSTORE_BASE64}" | base64 --decode > "${KEYSTORE_PATH}"
  chmod 600 "${KEYSTORE_PATH}"
  export ANDROID_KEYSTORE_PATH="${KEYSTORE_PATH}"
  echo "使用 GitHub Secrets 中的 Android release 签名。"
else
  echo "未配置 Android release 签名，将使用调试密钥生成可安装的兜底 APK。"
fi

cd "${ROOT_DIR}/android"
./gradlew --no-daemon assembleRelease

APK_SOURCE="${ROOT_DIR}/android/app/build/outputs/apk/release/app-release.apk"
if [[ ! -f "${APK_SOURCE}" ]]; then
  echo "未找到 release APK：${APK_SOURCE}" >&2
  exit 1
fi

cp "${APK_SOURCE}" "${ROOT_DIR}/release/mobile/我的衣柜-1.0.0-Android.apk"
ls -lh "${ROOT_DIR}/release/mobile/我的衣柜-1.0.0-Android.apk"

