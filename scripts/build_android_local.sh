#!/usr/bin/env bash
set -euo pipefail
project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$project_root/apps/mobile"
export LOSTLINK_LOCAL_ANDROID=1
export EXPO_PUBLIC_SUPABASE_URL=http://10.0.2.2:56321
export EXPO_PUBLIC_API_URL=http://10.0.2.2:8008
npx expo prebuild --platform android --no-install
cd android
./gradlew assembleRelease --no-daemon --max-workers=2 -Dorg.gradle.jvmargs='-Xmx2048m -XX:MaxMetaspaceSize=768m'
mkdir -p "$project_root/artifacts"
cp app/build/outputs/apk/release/app-release.apk "$project_root/artifacts/lostlink-local-emulator.apk"
