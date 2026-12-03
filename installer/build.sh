#!/bin/sh
# 설치 프로그램 빌드 (Linux: apt install nsis). 버전은 extension/manifest.json에서 읽음.
set -e
cd "$(dirname "$0")"
VER=$(python3 -c "import json;print(json.load(open('../extension/manifest.json'))['version'])")
mkdir -p build
makensis -V2 -DAPPVER=$VER connect.nsi
makensis -V2 -DAPPVER=$VER updater.nsi
makensis -V2 -DAPPVER=$VER setup.nsi
echo "built build/WebMacro_Setup_$VER.exe"
