import { getProjects, getProject } from '../store';
import { icon } from '../ui';
import { fmtDate, todayISO, daysUntil } from '../lib';

type UrgencyKey = 'urge' | 'soon' | 'normal' | 'fine';

interface TaskRow {
  pid: string;
  pname: string;
  task: import('../data/types').ProjectTask;
}

function urgencyOf(task: import('../data/types').ProjectTask): UrgencyKey {
  if (task.status === 'done') return 'fine';
  if (!task.end) return 'fine';
  const d = daysUntil(task.end);
  if (d < 0) return 'urge';      // 已逾期
  if (d <= 1) return 'urge';     // 今日到期（d=0 今日，d=1 明日临界归紧急）
  if (d <= 3) return 'soon';
  if (d <= 7) return 'normal';
  return 'fine';
}

/** 行背景：逾期红 / 今日到期橙 / 已完成灰 */
function rowBg(task: import('../data/types').ProjectTask): string {
  if (task.status === 'done') return 'background:#F2F4F7;color:#9AA7B8';
  if (!task.end) return '';
  const d = daysUntil(task.end);
  if (d < 0) return 'background:#FBE9E9';
  if (d === 0) return 'background:#FCF0E2';
  return '';
}

const URGENCY_META: Record<UrgencyKey, { label: string; dot: string; color: string; bg: string; rank: number }> = {
  urge: { label: '紧急', dot: '🔴', color: '#C00000', bg: '#FBE9E9', rank: 0 },
  soon: { label: '较急', dot: '🟠', color: '#C25E00', bg: '#FCF0E2', rank: 1 },
  normal: { label: '一般', dot: '🟡', color: '#8A5A00', bg: '#FBF2DA', rank: 2 },
  fine: { label: '正常', dot: '🟢', color: '#4A8A3A', bg: '#E8F3E4', rank: 3 },
};

export function renderTasks(): string {
  const projects = getProjects();
  const rows: TaskRow[] = [];
  for (const p of projects) {
    for (const task of p.tasks ?? []) rows.push({ pid: p.id, pname: p.name, task });
  }

  const projSel = projects
    .map(p => `<option value="${escAttr(p.id)}">${esc(p.name)}</option>`)
    .join('');

  return `
  <div class="p-5 flex flex-col gap-4">
    <div class="flex items-center justify-between">
      <h2 class="text-[16px] font-semibold text-[#2B3A4A]">任务清单</h2>
      <span class="text-[12px] text-[#6B7A90]">${rows.length} 项任务</span>
    </div>

    <div class="flex items-center gap-3 flex-wrap bg-white rounded-lg border border-[#E1E8F0] px-3 py-2">
      <select id="tk-filter-proj" class="h-8 px-2 rounded border border-[#E1E8F0] text-[13px] text-[#2B3A4A] bg-white outline-none focus:border-[#5B9BD5]">
        <option value="">全部项目</option>${projSel}
      </select>
      <select id="tk-filter-urg" class="h-8 px-2 rounded border border-[#E1E8F0] text-[13px] text-[#2B3A4A] bg-white outline-none focus:border-[#5B9BD5]">
        <option value="">全部紧要程度</option>
        <option value="urge">🔴 紧急</option>
        <option value="soon">🟠 较急</option>
        <option value="normal">🟡 一般</option>
        <option value="fine">🟢 正常</option>
      </select>
      <select id="tk-filter-status" class="h-8 px-2 rounded border border-[#E1E8F0] text-[13px] text-[#2B3A4A] bg-white outline-none focus:border-[#5B9BD5]">
        <option value="">全部状态</option>
        <option value="todo">待开始</option>
        <option value="doing">进行中</option>
        <option value="done">已完成</option>
      </select>
      <label class="flex items-center gap-1.5 text-[13px] text-[#2B3A4A] cursor-pointer ml-1">
        <input id="tk-showdone" type="checkbox" class="accent-[#5B9BD5]" />
        显示已完成
      </label>
      <div class="flex-1"></div>
      <div class="flex items-center gap-2 text-[12px] text-[#6B7A90]">
        <span>🔴 紧急</span><span>🟠 较急</span><span>🟡 一般</span><span>🟢 正常</span>
      </div>
    </div>

    <div id="tk-table" class="bg-white rounded-lg border border-[#E1E8F0] overflow-hidden"></div>
  </div>`;
}

export function wireTasks(): void {
  const host = document.querySelector('[data-view]') as HTMLElement;
  const bind = () => {
    const proj = (document.getElementById('tk-filter-proj') as HTMLSelectElement)?.value ?? '';
    const urg = (document.getElementById('tk-filter-urg') as HTMLSelectElement)?.value ?? '';
    const st = (document.getElementById('tk-filter-status') as HTMLSelectElement)?.value ?? '';
    const showDone = (document.getElementById('tk-showdone') as HTMLInputElement)?.checked ?? false;
    renderTable(proj, urg, st, showDone);
  };

  host.addEventListener('change', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('#tk-filter-proj, #tk-filter-urg, #tk-filter-status, #tk-showdone')) bind();
  });

  bind();
}

function renderTable(proj: string, urg: string, st: string, showDone: boolean): void {
  const box = document.getElementById('tk-table');
  if (!box) return;
  const projects = getProjects();
  const rows: TaskRow[] = [];
  for (const p of projects) {
    if (proj && p.id !== proj) continue;
    for (const task of p.tasks ?? []) {
      const u = urgencyOf(task);
      if (!showDone && task.status === 'done') continue;
      if (urg && u !== urg) continue;
      if (st && task.status !== st) continue;
      rows.push({ pid: p.id, pname: p.name, task });
    }
  }

  rows.sort((a, b) => {
    const ra = URGENCY_META[urgencyOf(a.task)].rank;
    const rb = URGENCY_META[urgencyOf(b.task)].rank;
    if (ra !== rb) return ra - rb;
    return (a.task.end ?? '9999').localeCompare(b.task.end ?? '9999');
  });

  const today = todayISO();
  const header = `
    <div class="grid grid-cols-12 gap-2 items-center bg-[#EAF3FB] px-3 py-2 text-[12px] font-semibold text-[#2B3A4A]">
      <div class="col-span-4">任务名称</div>
      <div class="col-span-2">所属项目</div>
      <div class="col-span-2">负责人</div>
      <div class="col-span-2">截止日期</div>
      <div class="col-span-1">状态</div>
      <div class="col-span-1">紧要</div>
    </div>`;

  if (!rows.length) {
    box.innerHTML = header + `
      <div class="p-10 text-center text-[13px] text-[#9AA7B8]">暂无匹配的任务</div>`;
    return;
  }

  const body = rows.map(r => {
    const u = urgencyOf(r.task);
    const meta = URGENCY_META[u];
    const overdue = r.task.status !== 'done' && r.task.end && r.task.end < today;
    const isToday = r.task.status !== 'done' && r.task.end === today;
    const link = `<a href="#/project/${encodeURIComponent(r.pid)}" class="text-[#4A8BC2] hover:underline">${esc(r.task.name)}</a>`;
    const dueCell = r.task.end
      ? `<span class="${overdue ? 'text-[#C00000] font-semibold' : isToday ? 'text-[#C25E00] font-semibold' : ''}">${fmtDate(r.task.end)}${overdue ? ' 逾期' : isToday ? ' 今日到期' : ''}</span>`
      : '<span class="text-[#9AA7B8]">—</span>';
    return `
      <div class="grid grid-cols-12 gap-2 items-center px-3 py-2 border-t border-[#EEF2F7] text-[13px] text-[#2B3A4A] hover:brightness-[0.98]" style="${rowBg(r.task)}">
        <div class="col-span-4 flex items-center gap-1.5 min-w-0">
          ${r.task.milestone ? '<span class="text-[#C00000]">★</span>' : ''}
          ${link}
        </div>
        <a href="#/project/${encodeURIComponent(r.pid)}" class="col-span-2 text-[#6B7A90] hover:text-[#4A8BC2] truncate">${esc(r.pname)}</a>
        <div class="col-span-2 text-[#6B7A90]">${esc(r.task.owner || '—')}</div>
        <div class="col-span-2">${dueCell}</div>
        <div class="col-span-1">${statusText(r.task.status)}</div>
        <div class="col-span-1"><span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium" style="color:${meta.color};background:${meta.bg}">${meta.dot} ${meta.label}</span></div>
      </div>`;
  }).join('');

  box.innerHTML = header + body;
}

function statusText(st: string): string {
  if (st === 'done') return '<span class="text-[#4A8A3A]">完成</span>';
  if (st === 'doing') return '<span class="text-[#3D74A8]">进行中</span>';
  return '<span class="text-[#9AA7B8]">待开始</span>';
}

function esc(s: string): string {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
function escAttr(s: string): string {
  return esc(s);
}