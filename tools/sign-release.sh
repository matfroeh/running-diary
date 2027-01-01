#!/usr/bin/env bash
# Signs the release APK. Creates the signing key the first time. keytool and apksigner ask for the password,
# it is not stored anywhere. The release workflow passes it as SIGNING_PASSWORD instead.
# Android only accepts updates signed with the same key, so keep the key file and its password safe.
set -euo pipefail
cd "$(dirname "$0")/.."

key="${SIGNING_KEY:-$HOME/.android/running-diary.jks}"
sdk="${ANDROID_HOME:-$HOME/Android/Sdk}"
unsigned="src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release-unsigned.apk"
signed="running-diary.apk"

[ -f "$unsigned" ] || { echo "Build the app first: npm run tauri android build -- --apk --target aarch64"; exit 1; }
apksigner=$(find "$sdk/build-tools" -name apksigner | sort -V | tail -1)
[ -n "$apksigner" ] || { echo "apksigner not found in $sdk/build-tools"; exit 1; }

if [ ! -f "$key" ]; then
  echo "Creating the signing key $key. Choose a password (at least 6 characters)."
  (umask 077; keytool -genkeypair -keystore "$key" -alias running-diary -dname "CN=Running Diary" \
    -keyalg RSA -keysize 4096 -validity 36500)
  echo "Now sign the app with the same password."
fi

"$apksigner" sign --ks "$key" --ks-key-alias running-diary \
  ${SIGNING_PASSWORD:+--ks-pass env:SIGNING_PASSWORD} --out "$signed" "$unsigned"
"$apksigner" verify "$signed"
echo "Signed: $signed"
