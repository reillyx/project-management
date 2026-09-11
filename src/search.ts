// 全局搜索：顶部常驻搜索框，多字段模糊匹配项目，下拉结果跳转详情
import { getProjects } from './store';
import type { Project } from './data/types';
import { icon, esc } from './ui';

const HIGHLIGHT_FIELDS: Array<{ key: keyof Project; label: string }> = [
  { key: 'name', label: '项目' },
  { key: 'customer', label: '客户' },
  { key: 'code', label: '编号' },
  { key: 'manager', label: '负责人' },
];

function match(project: Project, kw: string): Project[] | null {
  const fields: Array<{ label: string; values: string[] }> = [
    { label: '项目', values: [project.name] },
    { label: '客户', values: [project.customer] },
    { label: '编号', values: [project.code] },
    { label: '合同', values: [project.contract?.no ?? '', project.contract?.name ?? ''] },
    { label: '负责人', values: [project.manager] },
  ];
  const hit: Project[] = [];
  for (const f of fields) {
    const matched = f.values.some(v => v && v.toLowerCase().includes(kw));
    if (matched) {
      hit.push(project);
      break;
    }
  }
  return hit;
}

/** 创建并挂载全局搜索交互（附带结果下拉层） */
export function wireGlobalSearch(): void {
  const search = document.getElementById('globalSearch') as HTMLInputElement | null;
  if (!search) return;

  // 相对 input 定位的下拉容器
  let dropdown: HTMLDivElement | null = null;
  let timer = 0;
  let lastKw = '';

  const removeDropdown = (): void => {
    dropdown?.remove();
    dropdown = null;
    lastKw = '';
  };

  const renderResults = (kw: string): void => {
    const q = kw.trim().toLowerCase();
    if (!q) {
      removeDropdown();
      return;
    }
    const projects = getProjects();
    const results = projects.filter(p => match(p, q)).slice(0, 8);

    // 重新渲染
    dropdown?.remove();
    dropdown = document.createElement('div');
    dropdown.className =
      'search-drop absolute left-0 right-0 top-full mt-1.5 bg-white border border-line rounded-lg shadow-xl z-50 overflow-hidden max-h-80 overflow-y-auto';
    dropdown.innerHTML = resultHTML(kw, results);
    const wrap = search.parentElement;
    if (wrap) {
      search.parentElement!.appendChild(dropdown);
    }

    // 行点击
    dropdown.querySelectorAll<HTMLElement>('[data-search-pid]').forEach(row => {
      row.addEventListener('click', () => {
        const pid = row.getAttribute('data-search-pid')!;
        removeDropdown();
        search.value = '';
        window.location.hash = `#/project/${pid}`;
      });
    });
    // 空态
    const viewAll = dropdown.querySelector<HTMLElement>('[data-search-all]');
    viewAll?.addEventListener('click', () => {
      removeDropdown();
      search.value = '';
      window.location.hash = '#/projects';
      setTimeout(() => {
        const proj = document.getElementById('projSearch') as HTMLInputElement | null;
        if (proj) {
          proj.value = kw;
          proj.dispatchEvent(new Event('input'));
        }
      }, 60);
    });
  };

  const resultHTML = (kw: string, results: Project[]): string => {
    const q = kw.trim().toLowerCase();
    if (results.length === 0) {
      return `<div class="px-3.5 py-3 text-[12px] text-ink-faint text-center">未找到与「${esc(kw.trim())}」匹配的项目</div>
        <button data-search-all class="w-full px-3.5 py-2.5 text-[12px] text-brand-deep hover:bg-brand-soft text-left border-t border-hair">在项目列表中查看更多… ${icon('chevron', 12)}</button>`;
    }
    const rows = results
      .map(p => {
        const label = findMatchLabel(p, q);
        return `<button data-search-pid="${p.id}" class="w-full flex items-center gap-2.5 px-3.5 py-2.5 hover:bg-brand-soft text-left border-b border-hair last:border-b-0">
          <span class="w-7 h-7 rounded flex items-center justify-center shrink-0 bg-brand-light text-brand-deep">${icon('folder', 14)}</span>
          <span class="flex-1 min-w-0">
            <span class="block text-[13px] text-ink truncate">${highlight(p.name, q)}</span>
            <span class="block text-[11px] text-ink-faint truncate">${esc(p.code)} · ${esc(p.customer)} · ${esc(label)}</span>
          </span>
          <span class="text-ink-faint shrink-0">${icon('chevron', 12)}</span>
        </button>`;
      })
      .join('');
    return `${rows}
      <button data-search-all class="w-full px-3.5 py-2.5 text-[12px] text-brand-deep hover:bg-brand-soft text-left border-t border-hair">查看全部 ${results.length} 条·在列表中查看更多 ${icon('chevron', 12)}</button>`;
  };

  const highlight = (text: string, q: string): string => {
    const idx = text.toLowerCase().indexOf(q);
    if (idx < 0) return esc(text);
    return `${esc(text.slice(0, idx))}<b class="text-brand-deep">${esc(text.slice(idx, idx + q.length))}</b>${esc(text.slice(idx + q.length))}`;
  };

  const findMatchLabel = (p: Project, q: string): string => {
    for (const f of HIGHLIGHT_FIELDS) {
      const v = p[f.key] as string;
      if (v && v.toLowerCase().includes(q)) return f.label;
    }
    const no = p.contract?.no ?? '';
    const cname = p.contract?.name ?? '';
    if (no.toLowerCase().includes(q) || cname.toLowerCase().includes(q)) return '合同';
    return '匹配';
  };

  // 输入即搜（防抖 300ms）
  search.addEventListener('input', () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      const kw = search.value;
      if (kw !== lastKw) {
        lastKw = kw;
        renderResults(kw);
      }
    }, 300);
  });

  search.addEventListener('focus', () => {
    if (search.value.trim()) renderResults(search.value);
  });

  // 失焦关闭（延迟让点击生效）
  document.addEventListener('click', (e: MouseEvent) => {
    const t = e.target as Node;
    if (!search.contains(t) && dropdown && !dropdown.contains(t)) {
      removeDropdown();
    }
  });

  search.addEventListener('keydown', e => {
    if (e.key === 'Escape') removeDropdown();
    if (e.key === 'Enter' && search.value.trim()) {
      removeDropdown();
      window.location.hash = '#/projects';
      setTimeout(() => {
        const proj = document.getElementById('projSearch') as HTMLInputElement | null;
        if (proj) {
          proj.value = search.value;
          proj.dispatchEvent(new Event('input'));
        }
      }, 60);
    }
  });
}