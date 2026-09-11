// 文件管理器：按「阶段 → 用途」二级目录存储
import { getProject, getProjects } from '../store';
import { PHASE_META, type PhaseKey } from '../data/types';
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
              return `<div class="flex items-center gap-2.5 px-3 py-2 rounded-md hover:bg-brand-soft transition-colors" style="cursor:pointer" data-dl="${fl.id}">
                <span class="w-7 h-8 rounded flex items-center justify-center text-white text-[10px] font-semibold shrink-0" style="background:${c}">${fl.ext.toUpperCase()}</span>
                <div class="flex-1 min-w-0">
                  <div class="text-[13px] text-ink truncate">${esc(fl.name)}.${esc(fl.ext)}</div>
                  <div class="text-[10px] text-ink-faint">${fl.size} · ${fmtDate(fl.updated)}</div>
                </div>
                <span class="text-brand-deep" title="下载">${icon('download', 14)}</span>
              </div>`;
            })
            .join('') ||
          `<div class="px-3 py-4 text-[12px] text-ink-faint text-center">（空目录）</div>`;
        return `<div class="card overflow-hidden">
          <div class="px-3 py-2.5 border-b border-hair flex items-center gap-2 bg-canvas/40">
            ${icon('folder', 15)} <span class="text-[13px] font-medium text-ink">${esc(f)}</span>
            <span class="text-[11px] text-ink-faint ml-auto">${files.length} 个文件</span>
          </div>
          <div class="p-1.5 space-y-0.5 bg-white">${fileRows}</div>
        </div>`;
      })
      .join('');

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
          <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">${folderCards}</div>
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

    root.querySelectorAll<HTMLElement>('[data-dl]').forEach(el => {
      el.addEventListener('click', () => {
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
  };

  render('initiate');
}