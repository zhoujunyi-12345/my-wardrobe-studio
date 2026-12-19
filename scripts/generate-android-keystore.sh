#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SIGNING_DIR="${ROOT_DIR}/.signing"
KEYSTORE_PATH="${SIGNING_DIR}/android-release.jks"
ENV_PATH="${SIGNING_DIR}/android-signing.env"

if ! command -v keytool >/dev/null 2>&1; then
  echo "未找到 keytool。请先安装 JDK 17 或 21。" >&2
  exit 1
fi

if [[ -f "${KEYSTORE_PATH}" ]]; then
  echo "签名密钥已存在：${KEYSTORE_PATH}" >&2
  echo "为避免覆盖后无法升级 APK，本脚本不会自动替换现有密钥。" >&2
  exit 1
fi

mkdir -p "${SIGNING_DIR}"
chmod 700 "${SIGNING_DIR}"

STORE_PASSWORD="$(openssl rand -hex 20)"
KEY_PASSWORD="${STORE_PASSWORD}"
KEY_ALIAS="mywardrobe"

keytool -genkeypair -v \
  -keystore "${KEYSTORE_PATH}" \
  -alias "${KEY_ALIAS}" \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000 \
  -storepass "${STORE_PASSWORD}" \
  -keypass "${KEY_PASSWORD}" \
  -dname "CN=My Wardrobe, OU=Course Project, O=My Wardrobe, L=Wuhan, ST=Hubei, C=CN"

cat > "${ENV_PATH}" <<EOF
ANDROID_KEYSTORE_PATH=${KEYSTORE_PATH}
ANDROID_KEYSTORE_PASSWORD=${STORE_PASSWORD}
ANDROID_KEY_ALIAS=${KEY_ALIAS}
ANDROID_KEY_PASSWORD=${KEY_PASSWORD}
EOF
chmod 600 "${KEYSTORE_PATH}" "${ENV_PATH}"

echo "已生成 Android release 签名："
echo "  密钥：${KEYSTORE_PATH}"
echo "  环境文件：${ENV_PATH}"
echo "请立即备份这两个文件；丢失密钥后旧版本 APK 将无法覆盖升级。"
