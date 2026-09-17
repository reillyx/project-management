// 文件管理器：按「阶段 → 用途」二级目录存储
// 含：总览（搜索/排序/类型筛选/最近tab/批量/列表网格/拖拽上传/预览）+ 单项目按阶段目录浏览
import { addLog, getProject, getProjects, updateProject } from '../store';
import { PHASE_META, type PhaseKey, type Project } from '../data/types';
import { USAGE_DIR_LIST } from '../data/mock';
import { esc, icon, toast } from '../ui';
import { fmtDate } from '../lib';
import { openPreview, dataUrlSize } from './preview';

const EXT_COLOR: Record<string, string> = {
  docx: '#2B6CB0',
  xlsx: '#2F855A',
  pdf: '#C53030',
  pptx: '#C05621',
  jpg: '#B7791F',
  png: '#B7791F',
  zip: '#6B46C1',
};

interface FileLike {
  id: string;
  name: string;
  ext: string;
  size: string;
  updated: string;
  data?: string; // dataURL / 对象存储 URL，存在则支持下载
}

/** 下载单个文件：dataURL 直接用，远程 URL 走 fetch+blob 保证跨域下载 */
async function downloadFile(fl: FileLike): Promise<void> {
  const filename = `${fl.name}.${fl.ext}`;
  try {
    if (fl.data?.startsWith('data:')) {
      const a = document.createElement('a');
      a.href = fl.data;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
    if (fl.data) {
      const resp = await fetch(fl.data);
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      return;
    }
    toast('该文件为占位记录，未保存实际内容，暂无法下载', 'warn');
  } catch {
    toast('下载失败，请稍后重试', 'warn');
  }
}

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

/** 把文件读成 dataURL */

/** 触发一次文件选择并回调文件列表 */
function pickFiles(accept: string, onFiles: (files: File[]) => void): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.multiple = true;
  input.style.display = 'none';
  document.body.appendChild(input);
  input.addEventListener('change', () => {
    const list = Array.from(input.files || []);
    input.remove();
    if (list.length) onFiles(list);
  });
  input.click();
}

function fileTimestamp(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN', { hour12: false });
}

function readAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('read fail'));
    r.readAsDataURL(file);
  });
}

/** 统一处理上传：写入指定 stage/folder 或合同附件，返回成功数量，并回调进度 */
async function uploadInto(
  p: Project,
  opts: {
    stage?: PhaseKey;
    folder?: string;
    contract?: boolean;
  },
  files: File[],
  onProgress?: (done: number, total: number) => void,
): Promise<number> {
  const entries: FileLike[] = [];
  const total = files.length;
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const dot = f.name.lastIndexOf('.');
    const base = dot > 0 ? f.name.slice(0, dot) : f.name;
    const ext = dot > 0 ? f.name.slice(dot + 1).toLowerCase() : 'bin';
    entries.push({
      id: `${p.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: base,
      ext,
      size: fmtSize(f.size),
      updated: new Date().toISOString(),
      data: await readAsDataURL(f),
    });
    onProgress?.(i + 1, total);
  }

  if (opts.contract) {
    const cur = p.contract?.files ?? [];
    const mapped = entries.map((e) => ({
      name: `${e.name}.${e.ext}`,
      size: 0,
      uploadedAt: e.updated,
      data: e.data,
    }));
    const incomingNames = new Set(mapped.map(file => file.name.toLowerCase()));
    updateProject(p.id, {
      contract: {
        ...(p.contract ?? { no: '', name: '', amount: '', signDate: '', payment: '' }),
        files: cur.filter(file => !incomingNames.has(file.name.toLowerCase())).concat(mapped),
      },
    });
  } else if (opts.stage && opts.folder) {
    const dir = { ...(p.filesDir ?? {}) };
    const stageDir = { ...(dir[opts.stage] ?? {}) };
    const previous = stageDir[opts.folder] || [];
    const incomingNames = new Set(entries.map(entry => `${entry.name}.${entry.ext}`.toLowerCase()));
    const folderFiles = previous.filter(entry => !incomingNames.has(`${entry.name}.${entry.ext}`.toLowerCase())).concat(entries);
    stageDir[opts.folder] = folderFiles;
    dir[opts.stage] = stageDir;
    updateProject(p.id, { filesDir: dir });
  }
  const location = opts.contract ? '合同附件' : `阶段「${opts.stage ?? ''}」/「${opts.folder ?? ''}」`;
  entries.forEach(entry => {
    const filename = `${entry.name}.${entry.ext}`;
    addLog({
      action: 'upload',
      target: 'file',
      projectId: p.id,
      detail: `上传或覆盖文件「${filename}」至${location}`,
    });
  });
  return entries.length;
}

/** 从任务清单上传成果文件，统一写入项目阶段目录。 */
export async function uploadTaskFiles(
  p: Project,
  stage: PhaseKey,
  folder: string,
  files: File[],
): Promise<number> {
  return uploadInto(p, { stage, folder }, files);
}

/** 全项目文件总览：收集所有项目（合同附件 + 阶段目录）的全部文件 */
interface Flat {
  uid: string;
  name: string;
  ext: string;
  size: string;
  bytes?: number;
  updated: string;
  data?: string;
  projectId: string;
  projectName: string;
  kind: 'ct' | 'dir';
  stage?: PhaseKey;
  stageName?: string;
  folder?: string;
  ctFile?: { name: string; size: number; uploadedAt: string; data?: string };
}

/** 二次确认浮层 */
function confirmFloat(anchor: HTMLElement, title: string, onOk: () => void): void {
  document.querySelectorAll('[data-confirm-pop]').forEach(el => el.remove());
  const pop = document.createElement('div');
  pop.setAttribute('data-confirm-pop', '');
  pop.className = 'fixed z-[70] w-64 rounded-lg bg-white border border-hair shadow-[0_12px_32px_rgba(43,58,74,0.18)] p-3 text-[13px]';
  pop.innerHTML = `
    <div class="flex items-start gap-2 text-ink">
      <span class="mt-0.5 text-[#E36C0A]">${icon('alert', 15)}</span>
      <div class="flex-1 leading-snug">${title}</div>
    </div>
    <div class="flex justify-end gap-2 mt-3">
      <button class="btn py-1 px-3 text-[12px]" data-pop-cancel>取消</button>
      <button class="py-1 px-3 text-[12px] rounded-md text-white bg-[#C00000] hover:bg-[#A80000] transition-colors" data-pop-ok>确认删除</button>
    </div>`;
  document.body.appendChild(pop);
  const r = anchor.getBoundingClientRect();
  const pw = pop.offsetWidth, ph = pop.offsetHeight;
  let left = r.right - pw;
  let top = r.bottom + 8;
  if (top + ph > window.innerHeight - 8) top = r.top - ph - 8;
  if (left < 8) left = 8;
  if (left + pw > window.innerWidth - 8) left = window.innerWidth - pw - 8;
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
  const remove = (): void => { pop.remove(); document.removeEventListener('mousedown', onDoc, true); document.removeEventListener('keydown', onKey, true); };
  pop.querySelector('[data-pop-ok]')?.addEventListener('click', () => { remove(); onOk(); });
  pop.querySelector('[data-pop-cancel]')?.addEventListener('click', remove);
  const onDoc = (ev: MouseEvent): void => { if (!pop.contains(ev.target as Node)) remove(); };
  const onKey = (ev: KeyboardEvent): void => { if (ev.key === 'Escape') remove(); };
  setTimeout(() => { document.addEventListener('mousedown', onDoc, true); document.addEventListener('keydown', onKey, true); }, 0);
}

/** 把匹配关键词转成高亮 HTML */

// ===================== 全局文件总览 =====================

// ===================== 单项目文件管理器 =====================
export function renderFiles(root: HTMLElement, projectId?: string, phase?: string): void {
  const projects = getProjects();
  // 一级菜单进入（无 projectId）：展示所有项目全部文件总览
  if (!projectId || !getProject(projectId)) {
    const projectCards = projects.map(p => {
      const stageCount = Object.values(p.filesDir ?? {}).reduce(
        (sum, stage) => sum + Object.values(stage).reduce((n, files) => n + files.length, 0),
        0,
      );
      const contractCount = p.contract?.files?.length ?? 0;
      return `<a href="#/files/${p.id}" class="card block p-4 hover:border-brand hover:shadow-sm transition-all">
        <div class="flex items-start gap-3">
          <div class="w-10 h-10 rounded-lg bg-brand-light text-brand-deep flex items-center justify-center shrink-0">${icon('folder', 19)}</div>
          <div class="min-w-0 flex-1">
            <div class="text-[14px] font-semibold text-ink truncate">${esc(p.name)}</div>
            <div class="text-[11px] text-ink-faint mt-0.5">${esc(p.code)} · ${esc(p.customer || '客户待完善')}</div>
            <div class="text-[12px] text-ink-soft mt-3">${stageCount + contractCount} 个文件 <span class="text-ink-faint">· ${stageCount} 个阶段文件 · ${contractCount} 个合同附件</span></div>
          </div>
          <span class="text-brand-deep">${icon('chevron', 16)}</span>
        </div>
      </a>`;
    }).join('');
    root.innerHTML = `<div class="max-w-[1000px] mx-auto space-y-4 view-enter">
      <div class="flex items-center gap-3">
        <div class="text-[15px] font-semibold text-ink">${icon('folder', 17)} 文件管理</div>
        <span class="text-[12px] text-ink-faint">请选择项目，再按阶段查看和上传文件</span>
      </div>
      ${projects.length
        ? `<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">${projectCards}</div>`
        : '<div class="card p-10 text-center text-ink-faint">暂无项目，请先创建项目</div>'}
    </div>`;
    return;
  }
  const pid = projectId && getProject(projectId) ? projectId : projects[0].id;
  const p = getProject(pid);
  if (!p) {
    root.innerHTML = `<div class="card p-10 text-center text-ink-faint">未找到项目</div>`;
    return;
  }
  const projRef = p;

  const initialStage = phase && USAGE_DIR_LIST.some(u => u.stage === phase)
    ? phase as PhaseKey
    : 'initiate';
  const render = (selStage: PhaseKey, selFolder?: string): void => {
    const folders = USAGE_DIR_LIST.find(u => u.stage === selStage)?.folders ?? [];
    const dir = p.filesDir[selStage] ?? {};

    const stageList = USAGE_DIR_LIST.map(u => {
      const m = PHASE_META[u.stage];
      const cnt = (u.folders ?? []).reduce(
        (acc, f) => acc + ((p.filesDir[u.stage]?.[f] ?? []) as unknown[]).length,
        0,
      );
      const active = u.stage === selStage;
      return `<button class="ft-cell flex items-center gap-2 px-3 py-2 rounded-md text-[13px] transition-colors text-left ${active ? 'bg-brand-light text-brand-deep font-medium' : 'text-ink-soft hover:bg-brand-soft'}"
        data-stage="${u.stage}">
        <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background:${m.color}"></span>
        <span class="flex-1">${m.name}</span>
        <span class="text-[11px] text-ink-faint">${cnt}</span>
      </button>`;
    }).join('');

    const folderCards = folders
      .map(f => {
        const files = (dir[f] ?? []) as FileLike[];
        const fileRows =
          files
            .map(fl => {
              const c = EXT_COLOR[fl.ext] ?? '#6B7A90';
              return `<div class="flex items-center gap-2.5 px-3 py-2 rounded-md hover:bg-brand-soft transition-colors group" data-dl="${fl.id}">
                <span class="w-7 h-8 rounded flex items-center justify-center text-white text-[10px] font-semibold shrink-0" style="background:${c}">${fl.ext.toUpperCase()}</span>
                <button class="flex-1 min-w-0 text-left group/pv" title="预览 / 下载" data-pv-file="${fl.id}">
                  <div class="text-[13px] text-ink truncate group-hover/pv:text-brand-deep transition-colors">${esc(fl.name)}.${esc(fl.ext)}</div>
                  <div class="text-[10px] text-ink-faint">${fl.size} · 上传/覆盖：${fileTimestamp(fl.updated)}</div>
                </button>
                <button class="text-danger/70 hover:text-danger opacity-0 group-hover:opacity-100 transition-opacity shrink-0" title="删除" data-del-file="${fl.id}">${icon('trash', 14)}</button>
                <span class="text-brand-deep shrink-0" title="下载" data-dl-file="${fl.id}">${icon('download', 14)}</span>
              </div>`;
            })
            .join('') ||
          `<div class="px-3 py-4 text-[12px] text-ink-faint text-center">（空目录）</div>`;
        return `<div class="card overflow-hidden">
          <div class="px-3 py-2.5 border-b border-hair flex items-center gap-2 bg-canvas/40">
            ${icon('folder', 15)} <span class="text-[13px] font-medium text-ink">${esc(f)}</span>
            <button class="btn py-0.5 px-2 text-[11px] ml-auto" data-up-folder data-stage="${selStage}" data-folder="${f}">${icon('upload', 11)} 上传</button>
            <span class="text-[11px] text-ink-faint">${files.length}</span>
          </div>
          <div class="p-1.5 space-y-0.5 bg-white">${fileRows}</div>
        </div>`;
      })
      .join('');

    // 合同附件区块
    const ctFiles = (p.contract?.files ?? []).map(f => ({
      id: `ct-${f.name}-${f.uploadedAt}`,
      name: f.name.replace(/\.[^.]+$/, ''),
      ext: (f.name.match(/\.([^.]+)$/)?.[1] ?? 'bin'),
      size: f.size ? fmtSize(f.size) : '—',
      updated: f.uploadedAt,
      data: f.data,
    }));
    const ctCard = `<div class="card overflow-hidden">
      <div class="px-3 py-2.5 border-b border-hair flex items-center gap-2 bg-brand-soft/60">
        ${icon('doc', 15)} <span class="text-[13px] font-medium text-ink">合同附件</span>
        <button class="btn py-0.5 px-2 text-[11px] ml-auto" data-up-ct>${icon('upload', 11)} 上传</button>
        <span class="text-[11px] text-ink-faint">${ctFiles.length}</span>
      </div>
      <div class="p-1.5 space-y-0.5 bg-white">${
        ctFiles.map(fl => {
          const c = EXT_COLOR[fl.ext] ?? '#6B7A90';
          return `<div class="flex items-center gap-2.5 px-3 py-2 rounded-md hover:bg-brand-soft transition-colors group" data-dl="${fl.id}">
            <span class="w-7 h-8 rounded flex items-center justify-center text-white text-[10px] font-semibold shrink-0" style="background:${c}">${fl.ext.toUpperCase()}</span>
            <button class="flex-1 min-w-0 text-left group/pv" data-pv-ct="${fl.id}">
              <div class="text-[13px] text-ink truncate group-hover/pv:text-brand-deep transition-colors">${esc(fl.name)}.${esc(fl.ext)}</div>
              <div class="text-[10px] text-ink-faint">${fl.size} · ${fmtDate(fl.updated)}</div>
            </button>
            <button class="text-danger/70 hover:text-danger opacity-0 group-hover:opacity-100 transition-opacity shrink-0" title="删除" data-del-ct-item="${fl.id}">${icon('trash', 14)}</button>
            <span class="text-brand-deep shrink-0" title="下载" data-dl-ct="${fl.id}">${icon('download', 14)}</span>
          </div>`;
        }).join('') ||
        `<div class="px-3 py-4 text-[12px] text-ink-faint text-center">（暂无合同附件）</div>`
      }
      </div>
    </div>`;

    const filesGrid = `${ctCard}${folderCards}`;

    // 面包屑：全部文件 > 项目 > 阶段 > 文件夹
    const crumb = (href: string, label: string, current = false): string => {
      const c = current ? 'text-ink-soft font-medium no-underline cursor-default' : 'text-brand-deep hover:underline cursor-pointer';
      return `<a href="${href}" class="${c}">${esc(label)}</a>`;
    };
    const breadcrumb = `<nav class="flex items-center gap-1.5 text-[12px]">
      ${crumb('#/files', '全部文件')}
      <span class="text-ink-faint">›</span>
      ${crumb(`#/project/${pid}`, p.name)}
      <span class="text-ink-faint">›</span>
      ${crumb(`#/files/${pid}/${selStage}`, PHASE_META[selStage].name, true)}
      ${selFolder ? `<span class="text-ink-faint">›</span><span class="text-ink-soft">${esc(selFolder)}</span>` : ''}
    </nav>`;

    root.innerHTML = `
    <div class="max-w-[1200px] mx-auto space-y-3 view-enter">
      <div class="flex items-center gap-3 flex-wrap">
        <div class="flex items-center gap-2 text-[15px] font-semibold text-ink">${icon('folder', 17)} 文件管理器</div>
        <select id="ftProject" class="input w-64">${projects
          .map(pr => `<option value="${pr.id}" ${pr.id === pid ? 'selected' : ''}>${esc(pr.name)}</option>`)
          .join('')}</select>
      </div>

      ${breadcrumb}

      <!-- 拖拽上传区（可折叠） -->
      <div class="card p-3" id="projDropWrap">
        <button class="flex items-center gap-1.5 text-[12px] text-ink-soft hover:text-ink transition-colors" data-toggle-projdrop>${icon('chevron-down', 12)} 拖拽上传到「${PHASE_META[selStage].name}」</button>
        <div id="projDropZone" class="mt-2 hidden">
          <div class="border-2 border-dashed border-line rounded-lg px-6 py-5 text-center transition-colors cursor-pointer" data-proj-drop>
            <div class="text-[13px] text-ink-soft">拖拽文件到此处，或点击选择文件，上传到「${PHASE_META[selStage].name}」的「${folders[0] ?? '合同文件'}」</div>
          </div>
          <div class="progress-track mt-2 ${ctx.uploading ? '' : 'hidden'}" id="projProgTrack"><div class="progress-fill" id="projProgFill" style="width:${ctx.upPercent}%"></div></div>
          <div class="text-[11px] text-ink-faint mt-1 ${ctx.uploading ? '' : 'hidden'}" id="projProgText">${ctx.upText || '上传中...'}</div>
        </div>
      </div>

      <div class="flex items-stretch">
        <div class="w-52 shrink-0 border rounded-lg bg-white p-2 space-y-0.5">${stageList}</div>
        <div class="flex-1 min-w-0 pl-3">
          <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">${filesGrid}</div>
        </div>
      </div>
    </div>`;

    root.querySelectorAll<HTMLElement>('.ft-cell').forEach(el => {
      el.addEventListener('click', () => {
        render(el.getAttribute('data-stage') as PhaseKey);
      });
    });
    const sel = root.querySelector('#ftProject') as HTMLSelectElement | null;
    sel?.addEventListener('change', () => {
      window.location.hash = `#/files/${sel.value}`;
    });

    // 单项目上传上下文
    const ctl = {
      track: root.querySelector('#projProgTrack') as HTMLElement,
      fill: root.querySelector('#projProgFill') as HTMLElement,
      text: root.querySelector('#projProgText') as HTMLElement,
      open: false,
    };
    const showCtx = (): void => {
      if (ctl.track) ctl.track.classList.toggle('hidden', !ctx.uploading);
      if (ctl.text) ctl.text.classList.toggle('hidden', !ctx.uploading);
      if (ctl.fill) ctl.fill.style.width = `${ctx.upPercent}%`;
      if (ctl.text) ctl.text.textContent = ctx.upText || '上传中...';
    };

    root.querySelector<HTMLElement>('[data-toggle-projdrop]')?.addEventListener('click', () => {
      const zone = root.querySelector('#projDropZone') as HTMLElement;
      if (zone) zone.classList.toggle('hidden');
    });
    const pdz = root.querySelector<HTMLElement>('[data-proj-drop]');
    if (pdz) {
      pdz.addEventListener('click', () => {
        pickFiles('.doc,.docx,.pdf,.xls,.xlsx,.ppt,.pptx,.zip,.jpg,.png,.gif', async (files) => {
          const target = folders[0] ?? '';
          await runProjUpload(files, target);
        });
      });
      pdz.addEventListener('dragover', (e) => { e.preventDefault(); pdz.classList.add('!border-brand', 'bg-brand-soft/60'); });
      pdz.addEventListener('dragleave', () => pdz.classList.remove('!border-brand', 'bg-brand-soft/60'));
      pdz.addEventListener('drop', (e) => {
        e.preventDefault();
        pdz.classList.remove('!border-brand', 'bg-brand-soft/60');
        const files = Array.from(e.dataTransfer?.files || []);
        if (files.length) void runProjUpload(files, folders[0] ?? '');
      });
    }

    async function runProjUpload(files: File[], folder: string): Promise<void> {
      ctx.uploading = true;
      ctx.upTotal = files.length;
      ctx.upDone = 0;
      ctx.upPercent = 0;
      ctx.upText = `上传中 (0/${files.length})`;
      showCtx();
      await uploadInto(projRef, { stage: selStage, folder }, files, (done, total) => {
        ctx.upDone = done; ctx.upTotal = total;
        ctx.upPercent = Math.round((done / total) * 100);
        ctx.upText = `上传中 (${done}/${total})`;
        showCtx();
      });
      ctx.uploading = false;
      toast(`已上传 ${files.length} 个文件至「${folder}」`, 'success');
      render(selStage, folder);
    }

    // 预览：目录内文件
    const findDirFile = (id: string): FileLike | undefined => {
      for (const folder of Object.values(p.filesDir)) {
        const f = (Object.values(folder).flat() as FileLike[]).find(x => x.id === id);
        if (f) return f;
      }
      return undefined;
    };
    root.querySelectorAll<HTMLElement>('[data-pv-file]').forEach(el => {
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const fl = findDirFile(el.getAttribute('data-pv-file') ?? '');
        if (!fl) { toast('文件不存在或已被移除', 'warn'); return; }
        openPreview({ name: `${fl.name}.${fl.ext}`, ext: fl.ext, data: fl.data, size: fl.data ? dataUrlSize(fl.data) : undefined, onDownload: () => void downloadFile(fl) });
      });
    });
    root.querySelectorAll<HTMLElement>('[data-dl-file]').forEach(el => {
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const fl = findDirFile(el.getAttribute('data-dl-file') ?? '');
        if (fl) void downloadFile(fl);
      });
    });

    // 预览：合同附件
    const findCtFile = (id: string): FileLike | undefined =>
      (p.contract?.files ?? []).map((f) => ({
        id: `ct-${f.name}-${f.uploadedAt}`,
        name: f.name.replace(/\.[^.]+$/, ''),
        ext: f.name.match(/\.([^.]+)$/)?.[1] ?? 'bin',
        size: '—',
        updated: f.uploadedAt,
        data: f.data,
      })).find(x => x.id === id);
    root.querySelectorAll<HTMLElement>('[data-pv-ct]').forEach(el => {
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const fl = findCtFile(el.getAttribute('data-pv-ct') ?? '');
        if (!fl) { toast('附件不存在或已被移除', 'warn'); return; }
        openPreview({ name: `${fl.name}.${fl.ext}`, ext: fl.ext, data: fl.data, size: fl.data ? dataUrlSize(fl.data) : undefined, onDownload: () => void downloadFile(fl) });
      });
    });

    // 下载：目录内文件（点击行）
    root.querySelectorAll<HTMLElement>('[data-dl]').forEach(el => {
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const target = el.getAttribute('data-dl');
        const fl = findDirFile(target ?? '');
        if (fl) { void downloadFile(fl); return; }
        toast('文件不存在或已被移除', 'warn');
      });
    });

    // 下载：合同附件
    root.querySelectorAll<HTMLElement>('[data-dl-ct]').forEach(el => {
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const id = el.getAttribute('data-dl-ct') ?? el.getAttribute('data-dl');
        const fl = findCtFile(id ?? '');
        if (fl) void downloadFile(fl);
      });
    });

    // 上传：目录
    root.querySelectorAll<HTMLElement>('[data-up-folder]').forEach(el => {
      el.addEventListener('click', () => {
        const stage = el.getAttribute('data-stage') as PhaseKey;
        const folder = el.getAttribute('data-folder') ?? '';
        pickFiles('.doc,.docx,.pdf,.xls,.xlsx,.ppt,.pptx,.zip', async (files) => {
          await uploadInto(p, { stage, folder }, files, (done, total) => {
            ctx.uploading = true; ctx.upDone = done; ctx.upTotal = total;
            ctx.upPercent = Math.round((done / total) * 100);
            ctx.upText = `上传中 (${done}/${total})`;
            showCtx();
          });
          ctx.uploading = false;
          toast(`已上传 ${files.length} 个文件至「${folder}」`, 'success');
          render(stage, folder);
        });
      });
    });

    // 上传：合同附件
    root.querySelector<HTMLElement>('[data-up-ct]')?.addEventListener('click', () => {
      pickFiles('.doc,.docx,.pdf,.xls,.xlsx,.ppt,.pptx,.zip', async (files) => {
        await uploadInto(p, { contract: true }, files, (done, total) => {
          ctx.uploading = true; ctx.upDone = done; ctx.upTotal = total;
          ctx.upPercent = Math.round((done / total) * 100);
          ctx.upText = `上传中 (${done}/${total})`;
          showCtx();
        });
        ctx.uploading = false;
        toast(`已上传 ${files.length} 个合同附件`, 'success');
        render(selStage);
      });
    });

    // 删除：目录内文件（内联确认）
    root.querySelectorAll<HTMLElement>('[data-del-file]').forEach(btn => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const id = btn.getAttribute('data-del-file');
        const dir = p.filesDir[selStage] ?? {};
        const folders = Object.keys(dir);
        for (const fld of folders) {
          const list = (dir[fld] ?? []) as FileLike[];
          const fl = list.find(x => x.id === id);
          if (fl) {
            confirmFloat(btn, `确定删除文件 ${fl.name}.${fl.ext} 吗？此操作不可恢复。`, () => {
              const newDir = { ...p.filesDir };
              const stt = { ...(newDir[selStage] ?? {}) };
              stt[fld] = list.filter(x => x.id !== id);
              newDir[selStage] = stt;
              updateProject(p.id, { filesDir: newDir });
              addLog({ action: 'delete', target: 'file', projectId: p.id, detail: `删除文件「${fl.name}.${fl.ext}」` });
              toast(`已删除 ${fl.name}.${fl.ext}`, 'success');
              render(selStage, fld);
            });
            return;
          }
        }
      });
    });

    // 删除：合同附件（内联确认）
    root.querySelectorAll<HTMLElement>('[data-del-ct-item]').forEach(btn => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const id = btn.getAttribute('data-del-ct-item');
        const cur = p.contract?.files ?? [];
        const target = cur.find(f => `ct-${f.name}-${f.uploadedAt}` === id);
        if (target) {
          confirmFloat(btn, `确定删除文件 ${target.name} 吗？此操作不可恢复。`, () => {
            updateProject(p.id, {
              contract: { ...(p.contract ?? { no: '', name: '', amount: '', signDate: '', payment: '' }), files: cur.filter(f => f !== target) },
            });
            addLog({ action: 'delete', target: 'file', projectId: p.id, detail: `删除合同附件「${target.name}」` });
            toast(`已删除 ${target.name}`, 'success');
            render(selStage);
          });
        }
      });
    });
  };

  const ctx: { uploading: boolean; upMsg: string; upDone: number; upTotal: number; upPercent: number; upText: string } =
    { uploading: false, upMsg: '', upDone: 0, upTotal: 0, upPercent: 0, upText: '' };

  render(initialStage);
}