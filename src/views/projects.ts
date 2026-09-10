// 项目列表（一级视图）
import { activeStageIndex, collectReminders, getProjects, state, navigate } from '../store';
import { PHASE_META, PHASE_KEYS, type Project, type ProjectStage, type PhaseKey } from '../data/types';
import { addDays, fmtDate, LEVEL_META, todayISO } from '../lib';
import { USAGE_DIRS } from '../data/mock';
import { badge, contactBlock, esc, icon, priorityBadge, progressBar } from '../ui';

export interface ProjectForm {
  name: string;
  code: string;
  customer: string;
  priority: Project['priority'];
}

export function createEmptyProject(form: ProjectForm): Project {
  const base = todayISO();
  const stages: ProjectStage[] = PHASE_KEYS.map((k: PhaseKey, i: number) => {
    const planStart = i === 0 ? base : addDays(base, i * 7);
    const s: ProjectStage = {
      key: k,
      planStart,
      planEnd: addDays(planStart, 6),
      status: i === 0 ? 'active' : 'pending',
    };
    if (i === 0) s.actualStart = base;
    return s;
  });
  const filesDir: Record<string, Record<string, never[]>> = {};
  PHASE_KEYS.forEach(k => {
    filesDir[k] = {};
    USAGE_DIRS[k].forEach(f => (filesDir[k][f] = []));
  });
  const last = stages[stages.length - 1];
  const p: Project = {
    id: `p${Date.now()}`,
    code: form.code || `IT-${new Date().getFullYear()}-${String(Date.now()).slice(-3)}`,
    name: form.name || '未命名项目',
    customer: form.customer || '待定客户',
    category: '待定',
    manager: '—',
    contacts: {
      a: { party: '甲方', name: '待定', tel: '—' },
      b: { party: '乙方', name: '待定', tel: '—', role: 'tech' },
    },
    startDate: stages[0].planStart,
    endDate: last.planEnd,
    progress: 0,
    planStart: stages[0].planStart,
    planEnd: last.planEnd,
    stages,
    tasks: [],
    filesDir: filesDir as Record<string, Record<string, never[]>>,
    priority: form.priority || 'normal',
    budget: '待定',
  };
  return p;
}

export function renderProjects(root: HTMLElement): void {
  const projects = getProjects();
  const reminders = collectReminders();

  const alertOf = (pid: string): { level: 'overdue' | 'urgent' | 'warning' } | null => {
    const list = reminders.filter(r => r.projectId === pid);
    if (list.length === 0) return null;
    list.sort((a, b) => a.days - b.days);
    return { level: list[0].level };
  };

  const rows = projects
    .map(p => {
      const ai = activeStageIndex(p);
      const cur = p.stages[ai];
      const alert = alertOf(p.id);
      const alertCell = alert
        ? badge(LEVEL_META[alert.level].label, LEVEL_META[alert.level].color, LEVEL_META[alert.level].bg)
        : '<span class="text-ink-faint">—</span>';
      return `<tr class="border-b border-hair hover:bg-brand-soft/50 transition-colors" data-pid="${p.id}" style="cursor:pointer">
        <td class="table-td">
          <div class="text-[13px] font-medium text-ink">${esc(p.name)}</div>
          <div class="text-[11px] text-ink-faint mt-0.5">${esc(p.code)} · ${esc(p.customer)}</div>
        </td>
        <td class="table-td">${contactBlock(p.contacts)}</td>
        <td class="table-td">
          <div class="w-40 space-y-1">
            <div class="text-[11px] text-ink-soft flex justify-between"><span>${cur ? PHASE_META[cur.key].name : '已完成'}</span><span>${p.progress}%</span></div>
            ${progressBar(p.progress, cur ? PHASE_META[cur.key].color : '#70AD47')}
          </div>
        </td>
        <td class="table-td text-[12px] text-ink-soft">${fmtDate(p.planStart)}<br/>${fmtDate(p.planEnd)}</td>
        <td class="table-td">${priorityBadge(p.priority)}</td>
        <td class="table-td">${alertCell}</td>
        <td class="table-td"><span class="text-brand-deep">${icon('chevron', 15)}</span></td>
      </tr>`;
    })
    .join('');

  root.innerHTML = `
  <div class="max-w-[1280px] mx-auto space-y-4 view-enter">
    <div class="flex items-center gap-3 flex-wrap">
      <div class="flex-1 min-w-[220px]">
        <div class="flex items-center gap-2 text-[15px] font-semibold text-ink">${icon('list', 17)} 项目列表</div>
      </div>
      <div class="flex items-center gap-2">
        <div class="input flex items-center gap-2 px-2.5 py-1.5 w-56">
          <span class="text-ink-faint">${icon('search', 14)}</span>
          <input id="projSearch" class="outline-none text-[13px] w-full bg-transparent" placeholder="搜索项目 / 编号 / 客户" />
        </div>
        <button id="projNew" class="btn-primary">${icon('plus', 14)} 新建项目</button>
      </div>
    </div>

    <div class="card overflow-hidden">
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 px-4 py-3 border-b border-hair bg-canvas/40" id="filters"></div>
      <table class="w-full border-collapse">
        <thead class="bg-canvas/60">
          <tr>
            <th class="table-th w-[26%]">项目</th>
            <th class="table-th">项目对接人</th>
            <th class="table-th">当前阶段 / 进度</th>
            <th class="table-th">计划周期</th>
            <th class="table-th">优先级</th>
            <th class="table-th">到期预警</th>
            <th class="table-th w-10"></th>
          </tr>
        </thead>
        <tbody id="projBody">${rows}</tbody>
      </table>
      <div id="empty" class="${projects.length ? 'hidden' : ''} px-4 py-12 text-center text-ink-faint">暂无项目，点击「新建项目」创建</div>
    </div>
  </div>`;

  // 行点击 -> 项目详情
  root.querySelectorAll('tr[data-pid]').forEach(tr => {
    tr.addEventListener('click', () => {
      const pid = tr.getAttribute('data-pid');
      if (pid) navigate(`#/project/${pid}`);
    });
  });

  // 新建项目 modal
  const newBtn = root.querySelector('#projNew');
  newBtn?.addEventListener('click', () => openNewModal(root));

  // 搜索过滤
  const search = root.querySelector('#projSearch') as HTMLInputElement | null;
  search?.addEventListener('input', () => {
    const q = (search.value || '').trim().toLowerCase();
    root.querySelectorAll<HTMLElement>('tr[data-pid]').forEach(tr => {
      const text = (tr.textContent || '').toLowerCase();
      tr.style.display = !q || text.includes(q) ? '' : 'none';
    });
    const visible = Array.from(root.querySelectorAll('tr[data-pid]')).some(
      tr => (tr as HTMLElement).style.display !== 'none',
    );
    const empty = root.querySelector('#empty');
    if (empty) empty.classList.toggle('hidden', visible);
  });
}

export function openNewModal(root: HTMLElement): void {
  const bg = document.createElement('div');
  bg.className = 'modal-mask';
  bg.innerHTML = `
    <div class="bg-white rounded-lg w-[480px] max-w-full shadow-xl border border-line">
      <div class="flex items-center justify-between px-5 py-3.5 border-b border-hair">
        <div class="text-[15px] font-semibold text-ink">${icon('plus', 16)} 新建项目</div>
        <button class="modal-close btn-ghost">${icon('x', 16)}</button>
      </div>
      <div class="px-5 py-4 space-y-3.5">
        <div>
          <label class="field-label">项目名称 *</label>
          <input id="np-name" class="input w-full" placeholder="如：XX 办公楼智能门禁系统项目" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="field-label">项目编号</label>
            <input id="np-code" class="input w-full" placeholder="自动生成" />
          </div>
          <div>
            <label class="field-label">客户名称</label>
            <input id="np-customer" class="input w-full" placeholder="如：XX 集团" />
          </div>
        </div>
        <div>
          <label class="field-label">优先级</label>
          <select id="np-priority" class="input w-full">
            <option value="normal">普通</option>
            <option value="high">重要</option>
            <option value="urgent">紧急</option>
          </select>
        </div>
      </div>
      <div class="flex justify-end gap-2 px-5 py-3.5 border-t border-hair bg-canvas/40 rounded-b-lg">
        <button class="modal-close btn">取消</button>
        <button id="np-submit" class="btn-primary">创建项目</button>
      </div>
    </div>`;
  document.body.appendChild(bg);

  const close = () => bg.remove();
  bg.querySelectorAll('.modal-close').forEach(b => b.addEventListener('click', close));
  bg.addEventListener('click', e => {
    if (e.target === bg) close();
  });
  bg.querySelector('#np-submit')?.addEventListener('click', () => {
    const name = (bg.querySelector('#np-name') as HTMLInputElement).value.trim();
    const code = (bg.querySelector('#np-code') as HTMLInputElement).value.trim();
    const customer = (bg.querySelector('#np-customer') as HTMLInputElement).value.trim();
    const priority = (bg.querySelector('#np-priority') as HTMLSelectElement).value as Project['priority'];
    if (!name) {
      alert('请输入项目名称');
      return;
    }
    const p = createEmptyProject({ name, code, customer, priority });
    state.projects.push(p);
    close();
    navigate(`#/project/${p.id}`);
  });
}