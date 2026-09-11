// 文件管理器：按「阶段 → 用途」二级目录存储
import { getProject, getProjects, updateProject } from '../store';
import { PHASE_META, type PhaseKey, type Project } from '../data/types';
import { USAGE_DIR_LIST } from '../data/mock';
import { esc, icon, toast } from '../ui';
import { fmtDate } from '../lib';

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
      toast(`已下载 ${filename}`, 'success');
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
      toast(`已下载 ${filename}`, 'success');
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
function readAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('read fail'));
    r.readAsDataURL(file);
  });
}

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

/** 统一处理上传：写入指定 stage/folder 或合同附件，返回成功数量 */
async function uploadInto(
  p: Project,
  opts: {
    stage?: PhaseKey;
    folder?: string;
    contract?: boolean;
  },
  files: File[],
): Promise<number> {
  const entries: FileLike[] = ([] as FileLike[]).concat(
    await Promise.all(
      files.map(async (f) => {
        const dot = f.name.lastIndexOf('.');
        const base = dot > 0 ? f.name.slice(0, dot) : f.name;
        const ext = dot > 0 ? f.name.slice(dot + 1).toLowerCase() : 'bin';
        return {
          id: `${p.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: base,
          ext,
          size: fmtSize(f.size),
          updated: new Date().toISOString().slice(0, 10),
          data: await readAsDataURL(f),
        };
      }),
    ),
  );
  if (opts.contract) {
    const cur = p.contract?.files ?? [];
    const mapped = entries.map((e) => ({
      name: `${e.name}.${e.ext}`,
      size: 0,
      uploadedAt: e.updated,
      data: e.data,
    }));
    updateProject(p.id, {
      contract: { ...(p.contract ?? { no: '', name: '', amount: '', signDate: '', payment: '' }), files: cur.concat(mapped) },
    });
  } else if (opts.stage && opts.folder) {
    const dir = { ...(p.filesDir ?? {}) };
    const stageDir = { ...(dir[opts.stage] ?? {}) };
    const folderFiles = (stageDir[opts.folder] || []).concat(entries);
    stageDir[opts.folder] = folderFiles;
    dir[opts.stage] = stageDir;
    updateProject(p.id, { filesDir: dir });
  }
  return entries.length;
}

export function renderFiles(root: HTMLElement, projectId?: string): void {
  const projects = getProjects();
  const pid = projectId && getProject(projectId) ? projectId : projects[0].id;
  const p = getProject(pid);
  if (!p) {
    root.innerHTML = `<div class="card p-10 text-center text-ink-faint">未找到项目</div>`;
    return;
  }

  const render = (selStage: PhaseKey): void => {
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
                <div class="flex-1 min-w-0">
                  <div class="text-[13px] text-ink truncate">${esc(fl.name)}.${esc(fl.ext)}</div>
                  <div class="text-[10px] text-ink-faint">${fl.size} · ${fmtDate(fl.updated)}</div>
                </div>
                <button class="text-danger/70 hover:text-danger opacity-0 group-hover:opacity-100 transition-opacity shrink-0" title="删除" data-del-file="${fl.id}">${icon('trash', 14)}</button>
                <span class="text-brand-deep shrink-0" title="下载">${icon('download', 14)}</span>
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

    // 合同附件区块（与项目页合同附件共用数据源）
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
            <div class="flex-1 min-w-0">
              <div class="text-[13px] text-ink truncate">${esc(fl.name)}.${esc(fl.ext)}</div>
              <div class="text-[10px] text-ink-faint">${fl.size} · ${fmtDate(fl.updated)}</div>
            </div>
            <button class="text-danger/70 hover:text-danger opacity-0 group-hover:opacity-100 transition-opacity shrink-0" title="删除" data-del-ct-item="${fl.id}">${icon('trash', 14)}</button>
            <span class="text-brand-deep shrink-0" title="下载" data-dl-ct="${fl.id}">${icon('download', 14)}</span>
          </div>`;
        }).join('') ||
        `<div class="px-3 py-4 text-[12px] text-ink-faint text-center">（暂无合同附件）</div>`
      }
      </div>
    </div>`;

    const filesGrid = `${ctCard}${folderCards}`;

    root.innerHTML = `
    <div class="max-w-[1200px] mx-auto space-y-3 view-enter">
      <div class="flex items-center gap-3 flex-wrap">
        <div class="flex items-center gap-2 text-[15px] font-semibold text-ink">${icon('folder', 17)} 文件管理器</div>
        <span class="badge-proto text-[11px] text-ink-faint">按「阶段 → 用途」二级目录存储</span>
        <div class="flex-1"></div>
        <select id="ftProject" class="input w-64">${projects
          .map(pr => `<option value="${pr.id}" ${pr.id === pid ? 'selected' : ''}>${esc(pr.name)}</option>`)
          .join('')}</select>
      </div>

      <div class="flex items-center gap-1.5 text-[12px]">
        <a href="#/project/${pid}" class="text-brand-deep hover:underline">${esc(p.name)}</a>
        <span class="text-ink-faint">/</span>
        <span class="text-ink-faint">阶段：</span>
        <span class="font-medium text-ink">${PHASE_META[selStage].name}</span>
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

    // 下载：目录内文件
    root.querySelectorAll<HTMLElement>('[data-dl]').forEach(el => {
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const target = el.getAttribute('data-dl');
        for (const folder of Object.values(p.filesDir)) {
          const fl = (Object.values(folder).flat() as FileLike[]).find(x => x.id === target);
          if (fl) {
            void downloadFile(fl);
            return;
          }
        }
        toast('文件不存在或已被移除', 'warn');
      });
    });

    // 下载：合同附件
    root.querySelectorAll<HTMLElement>('[data-dl-ct]').forEach(el => {
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const id = el.getAttribute('data-dl-ct') ?? el.getAttribute('data-dl');
        const fl = (p.contract?.files ?? []).map((f, i) => ({
          id: `ct-${f.name}-${f.uploadedAt}`,
          name: f.name.replace(/\.[^.]+$/, ''),
          ext: (f.name.match(/\.([^.]+)$/)?.[1] ?? 'bin'),
          size: '—',
          updated: f.uploadedAt,
          data: f.data,
        })).find(x => x.id === id);
        if (fl) void downloadFile(fl);
      });
    });

    // 上传：目录
    root.querySelectorAll<HTMLElement>('[data-up-folder]').forEach(el => {
      el.addEventListener('click', () => {
        const stage = el.getAttribute('data-stage') as PhaseKey;
        const folder = el.getAttribute('data-folder') ?? '';
        pickFiles('.doc,.docx,.pdf,.xls,.xlsx,.ppt,.pptx,.zip', async (files) => {
          const n = await uploadInto(p, { stage, folder }, files);
          toast(`已上传 ${n} 个文件至「${folder}」`, 'success');
        });
      });
    });

    // 上传：合同附件
    root.querySelector<HTMLElement>('[data-up-ct]')?.addEventListener('click', () => {
      pickFiles('.doc,.docx,.pdf,.xls,.xlsx,.ppt,.pptx,.zip', async (files) => {
        const n = await uploadInto(p, { contract: true }, files);
        toast(`已上传 ${n} 个合同附件`, 'success');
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
            const newDir = { ...p.filesDir };
            const st = { ...(newDir[selStage] ?? {}) };
            st[fld] = list.filter(x => x.id !== id);
            newDir[selStage] = st;
            updateProject(p.id, { filesDir: newDir });
            toast(`已删除 ${fl.name}.${fl.ext}`, 'success');
            return;
          }
        }
        toast('文件不存在或已被移除', 'warn');
      });
    });

    // 删除：合同附件
    root.querySelectorAll<HTMLElement>('[data-del-ct-item]').forEach(btn => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const id = btn.getAttribute('data-del-ct-item');
        const cur = p.contract?.files ?? [];
        const target = cur.find(f => `ct-${f.name}-${f.uploadedAt}` === id);
        if (target) {
          updateProject(p.id, {
            contract: { ...(p.contract ?? { no: '', name: '', amount: '', signDate: '', payment: '' }), files: cur.filter(f => f !== target) },
          });
          toast(`已删除 ${target.name}`, 'success');
        }
      });
    });
  };

  render('initiate');
}