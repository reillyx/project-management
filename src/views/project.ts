// 项目详情页（概览 / 对接人 / 阶段看板 / 任务）
import { activeStageIndex, collectReminders, getProject, navigate, removeProject, updateProject } from '../store';
import {
  PHASE_KEYS,
  PHASE_META,
  ROLE_META,
  type Contact,
  type Project,
  type ProjectStage,
  type ProjectTask,
  type StageStatus,
  type TaskStatus,
} from '../data/types';
import { daysUntil, fmtDate, LEVEL_META } from '../lib';
import {
  contactBlock,
  esc,
  icon,
  priorityBadge,
  progressBar,
  stageStatusBadge,
  taskStatusBadge,
  toast,
} from '../ui';

export function renderProjectDetail(root: HTMLElement, id: string): void {
  const p = getProject(id);
  if (!p) {
    root.innerHTML = `<div class="card p-10 text-center text-ink-faint">未找到该项目</div>`;
    return;
  }

  const reminders = collectReminders().filter(r => r.projectId === id);
  const alertBlocks = reminders
    .map(r => {
      const m = LEVEL_META[r.level];
      const d = daysUntil(r.date);
      return `<div class="flex items-center gap-2 text-[12px]">
        <span class="w-1.5 h-1.5 rounded-full" style="background:${m.color}"></span>
        <span style="color:${m.color}" class="font-medium">${m.label}</span>
        <span class="text-ink-soft">${esc(r.title)} · ${fmtDate(r.date)}${d < 0 ? ` · 已逾期${-d}天` : ''}</span>
      </div>`;
    })
    .join('');

  const overview = (label: string, value: string, ef?: { key: string; raw: string }) => `
    <div class="px-4 py-3">
      <div class="text-[11px] text-ink-faint flex items-center justify-between">${label}${ef ? '<span class="text-[9px] text-brand/70">双击编辑</span>' : ''}</div>
      <div class="text-[13px] font-medium text-ink mt-0.5${ef ? ' editable' : ''}"${ef ? ` data-edit="${ef.key}" data-evalue="${esc(ef.raw)}"` : ''}>${esc(value)}</div>
    </div>`;

  const stageCard = p.stages
    .map(st => {
      const m = PHASE_META[st.key];
      return `<div class="flex items-center gap-3 rounded-lg border border-hair bg-white p-3 ${st.status === 'active' ? 'ring-2 ring-brand/30' : ''}">
        <div class="flex flex-col items-center gap-1">
          <div class="w-8 h-8 rounded-lg flex items-center justify-center text-[13px] font-bold text-white" style="background:${st.status === 'pending' ? '#C5CEDA' : m.color}">${st.status === 'done' ? '✓' : m.code}</div>
        </div>
        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-1.5">
            <span class="text-[13px] font-semibold text-ink">${m.name}</span>
            ${stageStatusBadge(st.status)}
          </div>
          <div class="text-[11px] text-ink-faint mt-0.5">计划 ${fmtDate(st.planStart)} — ${fmtDate(st.planEnd)}</div>
        </div>
      </div>`;
    })
    .join('');

  const activeStage = p.stages[activeStageIndex(p)];
  const stageTasks = (activeStage ? p.tasks.filter(t => t.phase === activeStage.key) : []).slice(0, 8);

  const taskRows = stageTasks
    .map(t => `
      <tr class="border-b border-hair last:border-0">
        <td class="table-td">${esc(t.name)}${t.milestone ? ` <span class="text-[#B8860B]">◆</span>` : ''}</td>
        <td class="table-td text-[12px] text-ink-soft">${esc(t.owner)}</td>
        <td class="table-td">${taskStatusBadge(t.status)}</td>
        <td class="table-td text-[12px] text-ink-soft">${t.progress}%</td>
      </tr>`)
    .join('');

  const logRows = (p.logs ?? [])
    .slice()
    .reverse()
    .map(
      l => `<div class="flex items-start gap-2.5 px-4 py-2.5">
        <span class="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0" style="background:#5B9BD5"></span>
        <div class="min-w-0">
          <div class="text-[12px] text-ink">${esc(l.action)}</div>
          <div class="text-[10px] text-ink-faint mt-0.5">${esc(l.time)}</div>
        </div>
      </div>`,
    )
    .join('') || `<div class="px-4 py-6 text-center text-[12px] text-ink-faint">暂无操作记录</div>`;

  root.innerHTML = `
  <div class="max-w-[1200px] mx-auto space-y-4 view-enter">
    <div class="flex items-center gap-3 flex-wrap">
      <button class="btn" data-back>${icon('chevron', 12)} 返回列表</button>
      <div class="flex-1 min-w-0">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="text-[16px] font-semibold text-ink editable" data-edit="name" data-evalue="${esc(p.name)}">${esc(p.name)}</span>
          ${priorityBadge(p.priority)}
        </div>
        <div class="text-[12px] text-ink-faint mt-0.5">${esc(p.code)} · ${esc(p.customer)} · ${esc(p.category)}</div>
      </div>
      <a href="#/gantt/${p.id}" class="btn">${icon('calendar', 14)} 阶段甘特</a>
      <a href="#/gantt/${p.id}/${activeStage ? activeStage.key : 'dev'}" class="btn">${icon('list', 14)} 详细甘特</a>
      <a href="#/files/${p.id}" class="btn">${icon('folder', 14)} 文件管理</a>
      <a href="#/templates" class="btn-primary">${icon('doc', 14)} 生成文档</a>
      <button class="btn" data-prj-edit>${icon('edit', 14)} 编辑</button>
      <button class="btn" data-prj-del>${icon('trash', 14)} 删除</button>
    </div>

    ${alertBlocks ? `<div class="card px-4 py-3 flex flex-col gap-1.5">${alertBlocks}</div>` : ''}

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div class="lg:col-span-2 space-y-4">
        <div class="card overflow-hidden">
          <div class="px-4 py-3 border-b border-hair text-[14px] font-semibold text-ink flex items-center gap-2">${icon('doc', 15)} 项目概览</div>
          <div class="grid grid-cols-2 md:grid-cols-4 bg-white">
            ${overview('客户单位', p.customer, { key: 'customer', raw: p.customer })}
            ${overview('业务类别', p.category, { key: 'category', raw: p.category })}
            ${overview('项目负责人', p.manager, { key: 'manager', raw: p.manager })}
            ${overview('预算', p.budget, { key: 'budget', raw: p.budget })}
            ${overview('计划开始', fmtDate(p.planStart), { key: 'planStart', raw: p.planStart })}
            ${overview('计划交付', fmtDate(p.planEnd), { key: 'planEnd', raw: p.planEnd })}
            <div class="px-4 py-3">
              <div class="text-[11px] text-ink-faint">总体进度</div>
              <div class="mt-1.5 flex items-center gap-2">
                ${progressBar(p.progress, activeStage ? PHASE_META[activeStage.key].color : '#70AD47')}
                <span class="text-[13px] font-semibold text-ink">${p.progress}%</span>
              </div>
            </div>
            ${p.remark ? `<div class="col-span-2 md:col-span-4 border-t border-hair px-4 py-3"><span class="text-[11px] text-ink-faint flex items-center justify-between">备注<span class="text-[9px] text-brand/70">双击编辑</span></span><div class="text-[13px] text-ink mt-0.5 editable" data-edit="remark" data-evalue="${esc(p.remark)}">${esc(p.remark)}</div></div>` : ''}
          </div>
        </div>

        <div class="card overflow-hidden">
          <div class="px-4 py-3 border-b border-hair text-[14px] font-semibold text-ink flex items-center gap-2">${icon('doc', 15)} 合同信息</div>
          <div class="grid grid-cols-2 md:grid-cols-4 bg-white">
            ${overview('合同名称', p.contract?.name || '点击编辑', { key: 'contract.name', raw: p.contract?.name ?? '' })}
            ${overview('合同编号', p.contract?.no || '点击编辑', { key: 'contract.no', raw: p.contract?.no ?? '' })}
            ${overview('合同金额', p.contract?.amount || p.budget || '点击编辑', { key: 'contract.amount', raw: p.contract?.amount ?? '' })}
            ${overview('签订日期', p.contract?.signDate ? fmtDate(p.contract.signDate) : '点击编辑', { key: 'contract.signDate', raw: p.contract?.signDate ?? '' })}
            <div class="col-span-2 md:col-span-4 border-t border-hair px-4 py-3">
              <div class="text-[11px] text-ink-faint flex items-center justify-between">付款方式<span class="text-[9px] text-brand/70">双击编辑</span></div>
              <div class="text-[13px] text-ink mt-0.5 editable" data-edit="contract.payment" data-evalue="${esc(p.contract?.payment ?? '')}">${p.contract?.payment ? esc(p.contract.payment) : '—'}</div>
            </div>
            <div class="col-span-2 md:col-span-4 border-t border-hair px-4 py-3 flex items-center justify-between gap-3">
              <div class="text-[11px] text-ink-faint">合同附件 <span class="ml-1 text-[10px]">data/${p.id}/files/contracts/</span></div>
              <button id="ctUpload" class="btn py-1 px-2.5 shrink-0">${icon('upload', 13)} 上传附件</button>
            </div>
          </div>
        </div>

        <div class="card overflow-hidden">
          <div class="px-4 py-3 border-b border-hair text-[14px] font-semibold text-ink flex items-center gap-2">${icon('list', 15)} 阶段看板 <span class="text-[11px] font-normal text-ink-faint">（8 标准阶段）</span></div>
          <div class="p-4 bg-canvas/40 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">${stageCard}</div>
        </div>
      </div>

      <div class="space-y-4">
        <div class="card overflow-hidden">
          <div class="px-4 py-3 border-b border-hair text-[14px] font-semibold text-ink flex items-center gap-2">${icon('users', 15)} 项目对接人</div>
          <div class="p-4">
            ${contactBlock(p.contacts)}
            <div class="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-hair">
              <div class="text-[10px] text-ink-faint">我方角色</div>
              <div class="col-span-2 text-[11px] text-ink-faint">蓝=技术支持 / 黄=销售 / 绿=开发</div>
            </div>
          </div>
        </div>

        <div class="card overflow-hidden">
          <div class="px-4 py-3 border-b border-hair flex items-center justify-between">
            <span class="text-[14px] font-semibold text-ink flex items-center gap-2">${icon('check', 15)} 当前阶段任务</span>
            <a href="#/gantt/${p.id}/${activeStage ? activeStage.key : 'dev'}" class="text-[12px] text-brand-deep hover:underline">详细甘特 →</a>
          </div>
          <table class="w-full"><thead class="bg-canvas/50"><tr>
            <th class="table-th">任务</th><th class="table-th">负责人</th><th class="table-th">状态</th><th class="table-th">进度</th>
          </tr></thead><tbody>
            ${taskRows || `<tr><td colspan="4" class="table-td text-center text-ink-faint">当前阶段暂无任务</td></tr>`}
          </tbody></table>
        </div>

        <div class="card overflow-hidden">
          <div class="px-4 py-3 border-b border-hair text-[14px] font-semibold text-ink flex items-center gap-2">${icon('edit', 15)} 操作日志 <span class="ml-auto flex items-center gap-1 text-[11px] font-normal text-ink-faint">${icon('refresh', 12)} 自动记录</span></div>
          <div class="divide-y divide-hair bg-white">${logRows}</div>
        </div>
      </div>
    </div>
  </div>`;

  root.querySelector('[data-back]')?.addEventListener('click', () => {
    window.location.hash = '#/projects';
  });
  root.querySelector('#ctUpload')?.addEventListener('click', () => {
    toast(`附件已上传至 data/${p.id}/files/contracts/（原型演示）`);
  });
  root.querySelector('[data-prj-edit]')?.addEventListener('click', () => {
    openProjectEditorModal(p);
  });
  root.querySelector('[data-prj-del]')?.addEventListener('click', () => {
    if (window.confirm(`确认删除项目「${p.name}」？该操作不可撤销。`)) {
      removeProject(p.id);
      toast('项目已删除');
      navigate('#/projects');
    }
  });

  const baseContract = (): NonNullable<Project['contract']> => ({ no: '', name: '', amount: '', signDate: '', payment: '' });
  const editableFields: Record<string, { type: 'text' | 'date' | 'textarea'; set: (v: string) => void }> = {
    name: { type: 'text', set: v => updateProject(p.id, { name: v }) },
    customer: { type: 'text', set: v => updateProject(p.id, { customer: v }) },
    category: { type: 'text', set: v => updateProject(p.id, { category: v }) },
    manager: { type: 'text', set: v => updateProject(p.id, { manager: v }) },
    budget: { type: 'text', set: v => updateProject(p.id, { budget: v }) },
    planStart: { type: 'date', set: v => updateProject(p.id, { planStart: v }) },
    planEnd: { type: 'date', set: v => updateProject(p.id, { planEnd: v }) },
    remark: { type: 'textarea', set: v => updateProject(p.id, { remark: v }) },
    'contract.name': { type: 'text', set: v => updateProject(p.id, { contract: { ...(p.contract ?? baseContract()), name: v } }) },
    'contract.no': { type: 'text', set: v => updateProject(p.id, { contract: { ...(p.contract ?? baseContract()), no: v } }) },
    'contract.amount': { type: 'text', set: v => updateProject(p.id, { contract: { ...(p.contract ?? baseContract()), amount: v } }) },
    'contract.signDate': { type: 'date', set: v => updateProject(p.id, { contract: { ...(p.contract ?? baseContract()), signDate: v } }) },
    'contract.payment': { type: 'text', set: v => updateProject(p.id, { contract: { ...(p.contract ?? baseContract()), payment: v } }) },
  };

  const startInlineEdit = (el: HTMLElement): void => {
    const key = el.dataset.edit || '';
    const cfg = editableFields[key];
    if (!cfg) return;
    let cancelled = false;
    const input = cfg.type === 'textarea' ? document.createElement('textarea') : document.createElement('input');
    if (cfg.type === 'textarea') (input as HTMLTextAreaElement).rows = 2;
    if (cfg.type === 'date') (input as HTMLInputElement).type = 'date';
    else if (cfg.type === 'text') (input as HTMLInputElement).type = 'text';
    input.className = 'input' + (cfg.type === 'textarea' ? ' w-full' : '');
    input.value = el.dataset.evalue ?? '';
    el.textContent = '';
    el.appendChild(input);
    input.focus();
    const commit = () => {
      if (cancelled) return;
      cfg.set(input.value.trim());
      toast('已保存');
    };
    const cancel = () => {
      cancelled = true;
      el.textContent = el.dataset.evalue ?? '';
    };
    input.addEventListener('blur', commit);
    input.addEventListener('keydown', (e: Event) => {
      const ek = e as KeyboardEvent;
      if (ek.key === 'Enter') { e.preventDefault(); input.blur(); }
      else if (ek.key === 'Escape') cancel();
      e.stopPropagation();
    });
  };
  root.querySelectorAll<HTMLElement>('[data-edit]').forEach((el) => {
    el.addEventListener('dblclick', () => startInlineEdit(el));
  });
}

const STAGE_STATUS: Record<StageStatus, string> = { pending: '未开始', active: '进行中', done: '已完成' };
const TASK_STATUS: Record<TaskStatus, string> = { todo: '未开始', doing: '进行中', done: '已完成' };

export function openProjectEditorModal(p: Project): void {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';

  const statusOptions = (current: StageStatus): string =>
    (Object.keys(STAGE_STATUS) as StageStatus[])
      .map(s => `<option value="${s}" ${s === current ? 'selected' : ''}>${STAGE_STATUS[s]}</option>`)
      .join('');

  const taskRow = (t: ProjectTask): string => `
    <div class="task-row flex flex-wrap items-center gap-2 rounded border border-hair px-2 py-1.5 bg-white" data-tid="${t.id}">
      <input class="input flex-1 min-w-[110px]" data-field="name" value="${esc(t.name)}" placeholder="任务名称">
      <input class="input w-24" data-field="owner" value="${esc(t.owner)}" placeholder="负责人">
      <select class="input w-24" data-field="status">${(Object.keys(TASK_STATUS) as TaskStatus[]).map(s => `<option value="${s}" ${s === t.status ? 'selected' : ''}>${TASK_STATUS[s]}</option>`).join('')}</select>
      <div class="flex items-center gap-1"><input type="number" min="0" max="100" class="input w-14" data-field="progress" value="${t.progress}"><span class="text-[11px] text-ink-faint">%</span></div>
      <input type="date" class="input w-32" data-field="start" value="${t.start}">
      <input type="date" class="input w-32" data-field="end" value="${t.end}">
      <button type="button" class="btn-ghost text-[#C00000]" data-del-task title="删除任务">✕</button>
    </div>`;

  const stagePanel = p.stages
    .map((st, i) => {
      const tasks = p.tasks.filter(t => t.phase === st.key);
      return `<fieldset data-stage="${i}">
        <div class="flex flex-wrap items-center gap-2 pb-2 border-b border-hair">
          <span class="font-semibold text-ink text-[13px]">${PHASE_META[st.key].name}</span>
          <select class="input w-28" data-stage-status>${statusOptions(st.status)}</select>
          <input type="date" class="input w-36" data-stage-start value="${st.planStart}">
          <span class="text-ink-faint text-[11px]">—</span>
          <input type="date" class="input w-36" data-stage-end value="${st.planEnd}">
          <button type="button" class="btn-ghost ml-auto" data-add-task="${i}">＋ 添加任务</button>
        </div>
        <div class="mt-2 space-y-1.5" data-tasks="${i}">
          ${tasks.length ? tasks.map(taskRow).join('') : '<div class="text-[11px] text-ink-faint px-1 py-1">暂无子任务</div>'}
        </div>
      </fieldset>`;
    })
    .join('');

  bg.innerHTML = `
  <div class="modal w-[min(900px,94vw)] view-enter">
    <div class="modal-head flex items-center justify-between px-4 h-12 border-b border-hair">
      <span class="font-semibold text-ink text-[14px]">编辑项目：${esc(p.name)}</span>
      <button class="btn-ghost p-1" data-x>✕</button>
    </div>
    <div class="modal-body p-4 space-y-5 overflow-auto" style="max-height:72vh">
      <section class="space-y-3">
        <div class="text-[13px] font-semibold text-ink">基本信息</div>
        <div class="grid grid-cols-2 md:grid-cols-3 gap-3">
          <label class="block"><span class="text-[11px] text-ink-soft block mb-1">项目名称</span><input class="input w-full" id="pe-name" value="${esc(p.name)}"></label>
          <label class="block"><span class="text-[11px] text-ink-soft block mb-1">项目编号</span><input class="input w-full" id="pe-code" value="${esc(p.code)}"></label>
          <label class="block"><span class="text-[11px] text-ink-soft block mb-1">客户名称</span><input class="input w-full" id="pe-cust" value="${esc(p.customer)}"></label>
          <label class="block"><span class="text-[11px] text-ink-soft block mb-1">业务条线</span><input class="input w-full" id="pe-cat" value="${esc(p.category)}"></label>
          <label class="block"><span class="text-[11px] text-ink-soft block mb-1">我方负责人</span><input class="input w-full" id="pe-manager" value="${esc(p.manager)}"></label>
          <label class="block"><span class="text-[11px] text-ink-soft block mb-1">金额(元)</span><input class="input w-full" id="pe-budget" value="${esc(p.budget)}"></label>
          <label class="block"><span class="text-[11px] text-ink-soft block mb-1">项目等级</span>
            <select class="input w-full" id="pe-level">${(['A', 'B', 'C'] as const).map(l => `<option value="${l}" ${p.level === l ? 'selected' : ''}>${l}</option>`).join('')}</select>
          </label>
          <label class="block"><span class="text-[11px] text-ink-soft block mb-1">优先级</span>
            <select class="input w-full" id="pe-priority">${(['normal', 'high', 'urgent'] as const).map(pr => `<option value="${pr}" ${p.priority === pr ? 'selected' : ''}>${pr === 'normal' ? '普通' : pr === 'high' ? '高' : '紧急'}</option>`).join('')}</select>
          </label>
          <label class="block"><span class="text-[11px] text-ink-soft block mb-1">对接三方</span>
            <select class="input w-full" id="pe-third">${['no', 'yes'].map(v => `<option value="${v}" ${p.thirdParty === v ? 'selected' : ''}>${v === 'yes' ? '是' : '否'}</option>`).join('')}</select>
          </label>
          <label class="block"><span class="text-[11px] text-ink-soft block mb-1">计划开始</span><input type="date" class="input w-full" id="pe-ps" value="${p.planStart}"></label>
          <label class="block"><span class="text-[11px] text-ink-soft block mb-1">计划交付</span><input type="date" class="input w-full" id="pe-pe" value="${p.planEnd}"></label>
          <label class="block"><span class="text-[11px] text-ink-soft block mb-1">进度 %</span><input type="number" min="0" max="100" class="input w-full" id="pe-prog" value="${p.progress}"></label>
        </div>
      </section>
      <section class="space-y-3">
        <div class="text-[13px] font-semibold text-ink">合同信息</div>
        <div class="grid grid-cols-2 md:grid-cols-3 gap-3">
          <label class="block"><span class="text-[11px] text-ink-soft block mb-1">合同编号</span><input class="input w-full" id="pe-c-no" value="${esc(p.contract?.no ?? '')}"></label>
          <label class="block"><span class="text-[11px] text-ink-soft block mb-1">合同名称</span><input class="input w-full" id="pe-c-name" value="${esc(p.contract?.name ?? '')}"></label>
          <label class="block"><span class="text-[11px] text-ink-soft block mb-1">合同金额</span><input class="input w-full" id="pe-c-amt" value="${esc(p.contract?.amount ?? '')}"></label>
          <label class="block"><span class="text-[11px] text-ink-soft block mb-1">签订日期</span><input type="date" class="input w-full" id="pe-c-sign" value="${p.contract?.signDate ?? ''}"></label>
          <label class="block"><span class="text-[11px] text-ink-soft block mb-1">付款方式</span><input class="input w-full" id="pe-c-pay" value="${esc(p.contract?.payment ?? '')}"></label>
        </div>
      </section>
      <section class="space-y-3">
        <div class="text-[13px] font-semibold text-ink">对接人</div>
        <div class="grid grid-cols-2 md:grid-cols-3 gap-3">
          <label class="block"><span class="text-[11px] text-ink-soft block mb-1">甲方姓名</span><input class="input w-full" id="pe-a-name" value="${esc(p.contacts.a.name)}"></label>
          <label class="block"><span class="text-[11px] text-ink-soft block mb-1">甲方电话</span><input class="input w-full" id="pe-a-tel" value="${esc(p.contacts.a.tel)}"></label>
          <label class="block"><span class="text-[11px] text-ink-soft block mb-1">我方对接人</span><input class="input w-full" id="pe-b-name" value="${esc(p.contacts.b.name)}"></label>
          <label class="block"><span class="text-[11px] text-ink-soft block mb-1">我方电话</span><input class="input w-full" id="pe-b-tel" value="${esc(p.contacts.b.tel)}"></label>
          <label class="block"><span class="text-[11px] text-ink-soft block mb-1">我方角色</span>
            <select class="input w-full" id="pe-b-role">${(['tech', 'sales', 'dev'] as const).map(r => `<option value="${r}" ${p.contacts.b.role === r ? 'selected' : ''}>${ROLE_META[r].label}</option>`).join('')}</select>
          </label>
        </div>
      </section>
      <section class="space-y-3">
        <div class="text-[13px] font-semibold text-ink">阶段与任务</div>
        <div class="space-y-3">${stagePanel}</div>
      </section>
      <section class="space-y-3">
        <div class="text-[13px] font-semibold text-ink">交付物与备注</div>
        <textarea class="input w-full" id="pe-deliver" rows="2" placeholder="交付物清单（设备详情+产品清单）">${esc(p.deliverables ?? '')}</textarea>
        <textarea class="input w-full" id="pe-remark" rows="3" placeholder="情况备注">${esc(p.remark ?? '')}</textarea>
      </section>
    </div>
    <div class="modal-foot flex justify-end items-center gap-2 px-4 py-3 border-t border-hair">
      <span class="text-[11px] text-ink-faint mr-auto">修改将同步保存到本地 data/ 目录</span>
      <button class="btn" data-cancel>取消</button>
      <button class="btn-primary" data-save>保存</button>
    </div>
  </div>`;
  document.body.appendChild(bg);

  bg.querySelectorAll<HTMLButtonElement>('[data-add-task]').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = btn.dataset.addTask;
      const wrap = bg.querySelector<HTMLElement>(`[data-tasks="${idx}"]`);
      if (!wrap) return;
      wrap.querySelector('.text-ink-faint')?.remove();
      const tmp = document.createElement('div');
      tmp.innerHTML = taskRow({ id: `task_${Date.now()}_${Math.floor(Math.random() * 1e4)}`, name: '', phase: PHASE_KEYS[Number(idx)], owner: '', start: '', end: '', status: 'todo', progress: 0 });
      const node = tmp.firstElementChild as HTMLElement;
      wrap.appendChild(node);
      node.querySelector<HTMLElement>('[data-field="name"]')?.focus();
    });
  });
  bg.querySelectorAll<HTMLElement>('.task-row').forEach(row => {
    row.querySelector<HTMLButtonElement>('[data-del-task]')?.addEventListener('click', () => {
      row.remove();
    });
  });

  bg.querySelector('[data-x]')?.addEventListener('click', () => bg.remove());
  bg.querySelector('[data-cancel]')?.addEventListener('click', () => bg.remove());
  bg.querySelector('[data-save]')?.addEventListener('click', () => {
    const val = (id: string) => {
      const el = bg.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${id}`);
      return el ? el.value.trim() : '';
    };
    const stages: ProjectStage[] = [];
    const tasks: ProjectTask[] = [];
    PHASE_KEYS.forEach((key, idx) => {
      const fs = bg.querySelector<HTMLElement>(`[data-stage="${idx}"]`);
      const old = p.stages[idx];
      const fread = (sel: string) => (fs?.querySelector<HTMLInputElement | HTMLSelectElement>(sel)?.value ?? '');
      stages.push({
        key,
        planStart: fread('[data-stage-start]') || old?.planStart || '',
        planEnd: fread('[data-stage-end]') || old?.planEnd || '',
        status: (fread('[data-stage-status]') || 'pending') as StageStatus,
        actualStart: old?.actualStart,
        actualEnd: old?.actualEnd,
        note: old?.note,
      });
      fs?.querySelectorAll<HTMLElement>('.task-row').forEach((row, ti) => {
        const raw = (sel: string) => (row.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-field="${sel}"]`)?.value ?? '');
        const name = raw('name').trim();
        if (!name) return;
        tasks.push({
          id: row.dataset.tid ?? `task_${Date.now()}_${ti}`,
          name,
          phase: key,
          owner: raw('owner').trim(),
          start: raw('start'),
          end: raw('end'),
          status: (raw('status') || 'todo') as TaskStatus,
          progress: Math.max(0, Math.min(100, Number(raw('progress')) || 0)),
        });
      });
    });
    const patch: Partial<Project> = {
      name: val('pe-name') || p.name,
      code: val('pe-code') || p.code,
      customer: val('pe-cust') || p.customer,
      category: val('pe-cat') || p.category,
      manager: val('pe-manager') || p.manager,
      budget: val('pe-budget'),
      level: (val('pe-level') || 'B') as Project['level'],
      priority: (val('pe-priority') || 'normal') as Project['priority'],
      thirdParty: (val('pe-third') || 'no') as Project['thirdParty'],
      planStart: val('pe-ps') || p.planStart,
      planEnd: val('pe-pe') || p.planEnd,
      startDate: val('pe-ps') || p.startDate,
      endDate: val('pe-pe') || p.endDate,
      progress: Number(val('pe-prog')) || 0,
      deliverables: val('pe-deliver'),
      remark: val('pe-remark'),
      contract: {
        no: val('pe-c-no') || p.contract?.no || '',
        name: val('pe-c-name') || p.contract?.name || '',
        amount: val('pe-c-amt') || p.contract?.amount || '',
        signDate: val('pe-c-sign') || p.contract?.signDate || '',
        payment: val('pe-c-pay') || p.contract?.payment || '',
      },
      contacts: {
        a: { party: '甲方', name: val('pe-a-name') || p.contacts.a.name, tel: val('pe-a-tel') || p.contacts.a.tel },
        b: { party: '乙方', name: val('pe-b-name') || p.contacts.b.name, tel: val('pe-b-tel') || p.contacts.b.tel, role: (val('pe-b-role') || 'tech') as Contact['role'] },
      },
      stages,
      tasks,
    };
    updateProject(p.id, patch);
    bg.remove();
    toast('项目信息已保存');
  });
}