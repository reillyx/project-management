import { app, BrowserWindow, dialog } from 'electron';
import { fork, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

let serverProcess: ChildProcess | undefined;

function findPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });
}

async function startServer(workspace: string): Promise<number> {
  const port = await findPort();
  // 数据目录放在用户数据目录（可写）。安装版若放安装目录(Program Files)将只读导致保存失败。
  const dataDir = path.join(app.getPath('userData'), 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  serverProcess = fork(path.join(workspace, 'dist-server', 'server.js'), [], {
    cwd: workspace,
    env: {
      ...process.env,
      // 让子进程以纯 Node 运行 server，否则会当成 Electron 应用再开一个窗口
      ELECTRON_RUN_AS_NODE: '1',
      COZE_PROJECT_ENV: 'PROD',
      COZE_WORKSPACE_PATH: workspace,
      COZE_DATA_DIR: dataDir,
      HOSTNAME: '127.0.0.1',
      PORT: String(port),
    },
    stdio: 'ignore',
  });
  return port;
}

async function createWindow(): Promise<void> {
  const workspace = app.getAppPath();
  const port = await startServer(workspace);
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  win.loadURL(`http://127.0.0.1:${port}`);
}

app.whenReady().then(() => createWindow()).catch(error => {
  dialog.showErrorBox('项目管理系统启动失败', error instanceof Error ? error.message : String(error));
  app.quit();
});

app.on('window-all-closed', () => {
  if (serverProcess && !serverProcess.killed) serverProcess.kill();
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  if (serverProcess && !serverProcess.killed) serverProcess.kill();
});
