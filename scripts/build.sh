#!/bin/bash
set -Eeu
set -o pipefail 2>/dev/null || true

COZE_WORKSPACE_PATH="${COZE_WORKSPACE_PATH:-$(pwd)}"

cd "${COZE_WORKSPACE_PATH}"

echo "Installing dependencies..."
bash "$COZE_WORKSPACE_PATH/scripts/prepare-node-modules.sh" --prefer-frozen-lockfile --prefer-offline --loglevel debug --reporter=append-only

echo "Building frontend with Vite..."
pnpm vite build

echo "Bundling server with tsup..."
pnpm tsup server/server.ts --format cjs --platform node --target node22 --outDir dist-server --no-splitting --no-minify --external vite

# esbuild 在打包时会剥掉 node: 内置模块前缀；对 fs/path 等老模块无害，
# 但 node:sqlite（Node 22.5+ 新增）被剥成 require("sqlite") 后会在运行时 MODULE_NOT_FOUND。
# 这里把产物中错误的裸 sqlite 引用修正回 node:sqlite，保证生产可启动。
node -e "const fs=require('fs');const f='dist-server/server.js';const s=fs.readFileSync(f,'utf8');const fixed=s.replace(/require\((['\"])sqlite\1\)/g,'require(\"node:sqlite\")');if(fixed!==s){fs.writeFileSync(f,fixed);console.log('Patched node:sqlite require in dist-server/server.js');}"

echo "Build completed successfully!"
