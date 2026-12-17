# 项目管理系统（项目云枢）

面向 IT 集成项目的全生命周期管理工具。支持浏览器云端使用，也可打包为 Windows 本地桌面应用（免安装便携版），数据通过 SQLite 持久化。

## 功能

- 项目全生命周期：启动 / 规划 / 执行 / 收尾 / 交付 / 运维阶段管理
- 任务清单、里程碑、甘特图、任务日历
- 团队成员与对接人管理、产品 / 系统参数维护
- 模板中心：模板上传、富文本编辑、字段占位符填充、导出 Word
- 通知中心、操作日志、电子签名（手写 / 预置草书）
- 本地登录鉴权

## 技术栈

- 前端：Vite 7 + TypeScript + Tailwind CSS
- 后端：Express + TypeScript，RESTful API
- 数据库：SQLite（Node.js 内置 `node:sqlite`），单文件 `app.db`
- 桌面：Electron + electron-builder

## 开发

```bash
pnpm install
pnpm dev
```

浏览器打开 http://localhost:5000 。开发模式支持 HMR，前后端同一进程、同一端口。

代码检查：

```bash
pnpm ts-check
pnpm lint
```

## 构建与运行（云端 / 服务器）

```bash
pnpm build
pnpm start
```

生产模式由 Express 同时提供前端静态资源与 API。数据落盘到 `data/app.db`，首次启动自动建库。

## Windows 本地桌面版

### 便携版（推荐，免安装）

```bash
pnpm build:desktop:portable
```

产物：`release-fixed/项目管理系统-便携版-1.0.0.zip`。

解压后双击 `项目管理系统.exe` 即可运行，无需安装、不写入注册表。整个文件夹可随意移动、拷贝到其他 Windows 电脑使用。

### NSIS 安装程序

```bash
pnpm build:desktop
```

生成 setup.exe 安装器，支持选择安装路径、创建桌面 / 开始菜单快捷方式。需在 Windows 或带 wine 的环境执行打包。

### 桌面版说明

- 内嵌 Express 服务与 SQLite，数据完全保存在本机，不依赖云端。
- 数据目录为 Electron `userData`（如 `%APPDATA%/项目管理系统/data/app.db`），避免安装到受保护目录后无法写入。
- 卸载 / 重装应用不会自动删除该数据目录，升级保留数据。

## 数据持久性与备份

- 云端版：SQLite 落盘 `data/app.db`，长期保存，重启不丢。
- 本地版：SQLite 落盘用户目录 `app.db`，长期保存。
- 备份 / 迁移：直接复制 `app.db` 文件即可；恢复时替换同路径文件。

## 目录结构

```
├── electron/main.ts        # Electron 主进程（启动本地服务 + 创建窗口）
├── scripts/                # 构建与启动脚本（build/dev/start/build-desktop）
├── server/                 # Express 后端
│   ├── server.ts           # 服务入口
│   ├── routes/             # API 路由（/api/sync 全量同步 + CRUD）
│   ├── sqlite.ts           # SQLite 事务化全量读写
│   └── store.ts            # 内存快照与落库一致性
├── src/                    # 前端源码
│   ├── main.ts             # 路由 / 视图分发 / 启动恢复 / 持久化
│   ├── auth.ts             # 本地鉴权
│   ├── views/              # 各功能视图（项目/团队/模板/签名等）
│   └── data/               # 类型、种子数据、参数配置
├── data/app.db             # SQLite 数据库（运行时生成）
└── index.html              # 入口 HTML
```

## 默认账号

本地鉴权账号：`admin` / `123456`。
