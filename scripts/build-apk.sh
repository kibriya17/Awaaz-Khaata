#!/usr/bin/env bash
#
# Builds a debug APK of the web app without Android Studio.
#
# Uses the project-local toolchain in .android-tools/ when it exists; otherwise
# set JAVA_HOME (JDK 17) and ANDROID_HOME yourself. The signing key is the
# standard Android debug key, which is fine for installing on your own phone.
#
#   ./scripts/build-apk.sh
#   → apk/awaaz-khaata-debug.apk
#
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# Capacitor 7 compiles with Java 21, so prefer the 21 toolchain when present.
for candidate in "$ROOT"/.android-tools/jdk21/jdk-* "$ROOT"/.android-tools/jdk/jdk-*; do
  if [ -d "$candidate" ] && [ -z "${JAVA_HOME:-}" ]; then
    JAVA_HOME="$candidate"
  fi
done
if [ -d "$ROOT/.android-tools/sdk" ]; then
  ANDROID_HOME="${ANDROID_HOME:-$ROOT/.android-tools/sdk}"
fi

export JAVA_HOME ANDROID_HOME

# Gradle writes ~1 GB of caches; keep them (and its temp files) next to the
# toolchain instead of the system drive, which is often nearly full.
if [ -d "$ROOT/.android-tools" ]; then
  export GRADLE_USER_HOME="${GRADLE_USER_HOME:-$ROOT/.android-tools/gradle-home}"
  export TMPDIR="${TMPDIR:-$ROOT/.android-tools/tmp}"
  mkdir -p "$GRADLE_USER_HOME" "$TMPDIR"
fi

echo "▸ web build"
NODE_OPTIONS="--max-old-space-size=3072" npm run build

echo "▸ copying web assets into the Android project"
npx cap sync android

echo "▸ regenerating icons and splash"
node scripts/android-assets.mjs

echo "▸ gradle assembleDebug"
(cd android && ./gradlew --no-daemon assembleDebug)

mkdir -p apk
cp android/app/build/outputs/apk/debug/app-debug.apk apk/awaaz-khaata-debug.apk
echo "✓ apk/awaaz-khaata-debug.apk"
