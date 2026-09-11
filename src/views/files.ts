// 文件管理器：按「阶段 → 用途」二级目录存储
import { getProject, getProjects, updateProject, publish } from '../store';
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

/** 全项目文件总览：收集所有项目（合同附件 + 阶段目录）的全部文件，支持筛选/搜索/下载/批量删除 */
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

function renderAllFiles(root: HTMLElement, projects: Project[]): void {
  // 汇聚所有文件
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
    folder?: string;
    ctFile?: { name: string; size: number; uploadedAt: string; data?: string };
  }
  const collectAll = (): Flat[] => {
    const out: Flat[] = [];
    projects.forEach(pr => {
      (pr.contract?.files ?? []).forEach(f => {
        const idx = out.length;
        out.push({
          uid: `${pr.id}-ct-${idx}`,
          name: f.name.replace(/\.[^.]+$/, ''),
          ext: f.name.match(/\.([^.]+)$/)?.[1] ?? 'bin',
          size: f.size ? fmtSize(f.size) : '—',
          bytes: f.size,
          updated: f.uploadedAt,
          data: f.data,
          projectId: pr.id,
          projectName: pr.name,
          kind: 'ct',
          ctFile: f,
        });
      });
      (Object.keys(pr.filesDir ?? {}) as PhaseKey[]).forEach(st => {
        (Object.keys(pr.filesDir?.[st] ?? {})).forEach(folder => {
          ((pr.filesDir?.[st]?.[folder] ?? []) as FileLike[]).forEach(fl => {
            out.push({
              uid: fl.id,
              name: fl.name,
              ext: fl.ext,
              size: fl.size,
              updated: fl.updated,
              data: fl.data,
              projectId: pr.id,
              projectName: pr.name,
              kind: 'dir',
              stage: st,
              folder,
            });
          });
        });
      });
    });
    return out;
  };
  let all = collectAll();

  const removeFlat = (flat: Flat): void => {
    const pr = getProject(flat.projectId);
    if (!pr) return;
    if (flat.kind === 'ct' && flat.ctFile) {
      const files = (pr.contract?.files ?? []).filter(f => f !== flat.ctFile);
      const base = pr.contract ?? { no: '', name: '', amount: '', signDate: '', payment: '' };
      updateProject(pr.id, { contract: { no: base.no, name: base.name, amount: base.amount, signDate: base.signDate, payment: base.payment, files } });
    } else if (flat.kind === 'dir' && flat.stage && flat.folder) {
      const dir = { ...(pr.filesDir ?? {}) };
      const st = { ...(dir[flat.stage] ?? {}) };
      st[flat.folder] = (st[flat.folder] ?? []).filter((x: FileLike) => x.id !== flat.uid);
      dir[flat.stage] = st;
      updateProject(pr.id, { filesDir: dir });
    }
  };

  const render = (filterProject: string, q: string): void => {
    const kw = q.trim().toLowerCase();
    const rows = all.filter(f => {
      if (filterProject && f.projectId !== filterProject) return false;
      if (kw && !`${f.name}.${f.ext}`.toLowerCase().includes(kw)) return false;
      return true;
    });

    const projectSelect = `<select id="allProjFilter" class="input w-56">${[
      `<option value="">全部项目</option>`,
      ...projects.map(pr => `<option value="${pr.id}" ${filterProject === pr.id ? 'selected' : ''}>${esc(pr.name)}</option>`),
    ].join('')}</select>`;

    const body = rows.length
      ? rows.map(f => {
          const c = EXT_COLOR[f.ext] ?? '#6B7A90';
          return `<tr class="hover:bg-canvas/60 transition-colors" data-uid="${esc(f.uid)}" data-proj="${f.projectId}">
            <td class="py-2 px-3"><input type="checkbox" data-sel="${esc(f.uid)}" class="all-sel accent-[#5B9BD5]" /></td>
            <td class="py-2 px-3">
              <div class="flex items-center gap-2.5">
                <span class="w-7 h-8 rounded flex items-center justify-center text-white text-[10px] font-semibold shrink-0" style="background:${c}">${f.ext.toUpperCase()}</span>
                <div class="min-w-0">
                  <button class="text-[13px] text-ink truncate max-w-[220px] hover:text-brand-deep transition-colors" title="预览 / 下载" data-all-pv="${esc(f.uid)}">${esc(f.name)}.${esc(f.ext)}</button>
                </div>
              </div>
            </td>
            <td class="py-2 px-3 text-[12px] text-ink-soft whitespace-nowrap">${esc(f.projectName)}</td>
            <td class="py-2 px-3 text-[12px] text-ink-soft whitespace-nowrap">${f.updated ? fmtDate(f.updated) : '—'}</td>
            <td class="py-2 px-3 text-[12px] text-ink-soft whitespace-nowrap">${f.size}</td>
            <td class="py-2 px-3 text-right whitespace-nowrap">
              <button class="btn-ghost px-1.5 text-brand-deep" title="下载" data-all-dl="${esc(f.uid)}">${icon('download', 14)}</button>
              <button class="btn-ghost px-1.5 text-[#C00000]" title="删除" data-all-del="${esc(f.uid)}">${icon('trash', 14)}</button>
            </td>
          </tr>`;
        }).join('')
      : `<tr><td colspan="6" class="px-4 py-8 text-center text-[12px] text-ink-faint">没有匹配的文件</td></tr>`;

    root.innerHTML = `
    <div class="max-w-[1200px] mx-auto space-y-3 view-enter">
      <div class="flex items-center gap-3 flex-wrap">
        <div class="flex items-center gap-2 text-[15px] font-semibold text-ink">${icon('folder', 17)} 文件管理</div>
        <span class="badge-proto text-[11px] text-ink-faint">全部项目 · 共 ${all.length} 个文件</span>
        <div class="flex-1"></div>
        <div class="relative">
          <span class="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint">${icon('search', 14)}</span>
          <input id="allFileSearch" class="input pl-8 w-56" placeholder="搜索文件名" value="${esc(q)}" />
        </div>
        ${projectSelect}
        <button id="allBatchDel" class="btn ${rows.length ? '' : 'opacity-40 pointer-events-none'}">${icon('trash', 13)} 批量删除</button>
      </div>
      <div class="card overflow-hidden">
        <table class="w-full">
          <thead class="bg-canvas/50">
            <tr class="text-left text-[12px] text-ink-faint border-b border-line">
              <th class="py-2 px-3 w-8"><input type="checkbox" id="allSelectAll" class="all-sel accent-[#5B9BD5]" /></th>
              <th class="py-2 px-3 font-medium">文件名</th>
              <th class="py-2 px-3 font-medium">所属项目</th>
              <th class="py-2 px-3 font-medium">上传时间</th>
              <th class="py-2 px-3 font-medium">文件大小</th>
              <th class="py-2 px-3 font-medium text-right">操作</th>
            </tr>
          </thead>
          <tbody>${body}</tbody>
        </table>
      </div>
    </div>`;

    const search = root.querySelector('#allFileSearch') as HTMLInputElement;
    const projSel = root.querySelector('#allProjFilter') as HTMLSelectElement;
    search?.addEventListener('input', () => render(projSel?.value ?? filterProject, search.value));
    projSel?.addEventListener('change', () => render(projSel.value, search?.value ?? q));

    // 全选 / 单选状态
    const updateAll = (): void => {
      const boxes = Array.from(root.querySelectorAll<HTMLInputElement>('.all-sel[data-sel]'));
      const checked = boxes.filter(b => b.checked).length;
      const selAll = root.querySelector('#allSelectAll') as HTMLInputElement;
      if (selAll) { selAll.checked = checked === boxes.length && boxes.length > 0; selAll.indeterminate = checked > 0 && checked < boxes.length; }
    };
    root.querySelectorAll<HTMLInputElement>('.all-sel[data-sel]').forEach(b => b.addEventListener('change', updateAll));
    root.querySelector('#allSelectAll')?.addEventListener('change', (e) => {
      const on = (e.target as HTMLInputElement).checked;
      root.querySelectorAll<HTMLInputElement>('.all-sel[data-sel]').forEach(b => { b.checked = on; });
      updateAll();
    });

    // 单个删除（二次确认）
    root.querySelectorAll<HTMLElement>('[data-all-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        const uid = btn.getAttribute('data-all-del') ?? '';
        const flat = all.find(f => f.uid === uid);
        if (!flat) return;
        confirmFloat(btn, `确定删除文件 ${flat.name}.${flat.ext} 吗？此操作不可恢复。`, () => {
          removeFlat(flat);
          toast(`已删除 ${flat.name}.${flat.ext}`, 'success');
        });
      });
    });

    // 单个下载
    root.querySelectorAll<HTMLElement>('[data-all-dl]').forEach(btn => {
      btn.addEventListener('click', () => {
        const flat = all.find(f => f.uid === (btn.getAttribute('data-all-dl') ?? ''));
        if (flat) void downloadFile({ id: flat.uid, name: flat.name, ext: flat.ext, size: flat.size, updated: flat.updated, data: flat.data });
      });
    });

    // 单个预览（文件名点击）
    root.querySelectorAll<HTMLElement>('[data-all-pv]').forEach(btn => {
      btn.addEventListener('click', () => {
        const flat = all.find(f => f.uid === (btn.getAttribute('data-all-pv') ?? ''));
        if (!flat) return;
        openPreview({
          name: `${flat.name}.${flat.ext}`,
          ext: flat.ext,
          data: flat.data,
          size: flat.bytes ?? (flat.data ? dataUrlSize(flat.data) : undefined),
          onDownload: () => void downloadFile({ id: flat.uid, name: flat.name, ext: flat.ext, size: flat.size, updated: flat.updated, data: flat.data }),
        });
      });
    });

    // 批量删除（二次确认）
    root.querySelector('#allBatchDel')?.addEventListener('click', (e) => {
      const picked = Array.from(root.querySelectorAll<HTMLInputElement>('.all-sel[data-sel]:checked')).map(b => b.getAttribute('data-sel') ?? '');
      const flats = all.filter(f => picked.includes(f.uid));
      if (!flats.length) return;
      confirmFloat(e.target as HTMLElement, `确定删除选中的 ${flats.length} 个文件吗？此操作不可恢复。`, () => {
        flats.forEach(removeFlat);
        toast(`已删除 ${flats.length} 个文件`, 'success');
      });
    });
  };
  render('', '');
}

export function renderFiles(root: HTMLElement, projectId?: string): void {
  const projects = getProjects();
  // 一级菜单进入（无 projectId）：展示所有项目全部文件总览（筛选 / 搜索 / 批量删除）
  if (!projectId || !getProject(projectId)) {
    renderAllFiles(root, projects);
    return;
  }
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
                <button class="flex-1 min-w-0 text-left group/pv" title="预览 / 下载" data-pv-file="${fl.id}">
                  <div class="text-[13px] text-ink truncate group-hover/pv:text-brand-deep transition-colors">${esc(fl.name)}.${esc(fl.ext)}</div>
                  <div class="text-[10px] text-ink-faint">${fl.size} · ${fmtDate(fl.updated)}</div>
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

    // 下载：目录内文件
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
            confirmFloat(btn, `确定删除文件 ${fl.name}.${fl.ext} 吗？此操作不可恢复。`, () => {
              const newDir = { ...p.filesDir };
              const st = { ...(newDir[selStage] ?? {}) };
              st[fld] = list.filter(x => x.id !== id);
              newDir[selStage] = st;
              updateProject(p.id, { filesDir: newDir });
              toast(`已删除 ${fl.name}.${fl.ext}`, 'success');
            });
            return;
          }
        }
        toast('文件不存在或已被移除', 'warn');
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
            toast(`已删除 ${target.name}`, 'success');
          });
        }
      });
    });
  };

  render('initiate');
}