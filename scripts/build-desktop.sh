#!/bin/bash
set -Eeu
set -o pipefail 2>/dev/null || true

# 打包 Windows 桌面安装包（NSIS）或便携版（portable）。
# 用法: bash ./scripts/build-desktop.sh [nsis|portable]   默认 nsis
TARGET="${1:-nsis}"
COZE_WORKSPACE_PATH="${COZE_WORKSPACE_PATH:-$(pwd)}"
cd "${COZE_WORKSPACE_PATH}"

# 使用国内镜像下载 Electron / electron-builder 二进制，避免联网超时
export ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
export ELECTRON_BUILDER_BINARIES_MIRROR="https://npmmirror.com/mirrors/electron-builder-binaries/"

echo "==> Building frontend with Vite..."
pnpm vite build

echo "==> Bundling server with tsup..."
pnpm tsup server/server.ts --format cjs --platform node --target node22 --outDir dist-server --no-splitting --no-minify --external vite
# esbuild 会剥掉 node: 前缀；node:sqlite 被剥成 require("sqlite") 会导致运行时 MODULE_NOT_FOUND，这里修正。
node -e "const fs=require('fs');const f='dist-server/server.js';const s=fs.readFileSync(f,'utf8');const fixed=s.replace(/require\((['\"])sqlite\1\)/g,'require(\"node:sqlite\")');if(fixed!==s){fs.writeFileSync(f,fixed);console.log('Patched node:sqlite require in dist-server/server.js');}"

echo "==> Bundling electron main..."
pnpm tsup electron/main.ts --format cjs --platform node --target node22 --outDir dist-electron --no-splitting --no-minify --external electron

echo "==> Packaging Windows (${TARGET}) with electron-builder..."
pnpm electron-builder --win "${TARGET}"

echo "==> Desktop build completed! Output in release-fixed/"
