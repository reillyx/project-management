// 项目详情页（概览 / 对接人 / 阶段看板 / 任务）
import { activeStageIndex, collectReminders, getProject } from '../store';
import { PHASE_META } from '../data/types';
import { daysUntil, fmtDate, LEVEL_META } from '../lib';
import {
  contactBlock,
  esc,
  icon,
  priorityBadge,
  progressBar,
  stageStatusBadge,
  taskStatusBadge,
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

  const overview = (label: string, value: string) => `
    <div class="px-4 py-3">
      <div class="text-[11px] text-ink-faint">${label}</div>
      <div class="text-[13px] font-medium text-ink mt-0.5">${esc(value)}</div>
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

  root.innerHTML = `
  <div class="max-w-[1200px] mx-auto space-y-4 view-enter">
    <div class="flex items-center gap-3 flex-wrap">
      <button class="btn" data-back>${icon('chevron', 12)} 返回列表</button>
      <div class="flex-1 min-w-0">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="text-[16px] font-semibold text-ink">${esc(p.name)}</span>
          ${priorityBadge(p.priority)}
        </div>
        <div class="text-[12px] text-ink-faint mt-0.5">${esc(p.code)} · ${esc(p.customer)} · ${esc(p.category)}</div>
      </div>
      <a href="#/gantt/${p.id}" class="btn">${icon('calendar', 14)} 阶段甘特</a>
      <a href="#/gantt/${p.id}/${activeStage ? activeStage.key : 'dev'}" class="btn">${icon('list', 14)} 详细甘特</a>
      <a href="#/files/${p.id}" class="btn">${icon('folder', 14)} 文件管理</a>
    </div>

    ${alertBlocks ? `<div class="card px-4 py-3 flex flex-col gap-1.5">${alertBlocks}</div>` : ''}

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
      <div class="lg:col-span-2 space-y-4">
        <div class="card overflow-hidden">
          <div class="px-4 py-3 border-b border-hair text-[14px] font-semibold text-ink flex items-center gap-2">${icon('doc', 15)} 项目概览</div>
          <div class="grid grid-cols-2 md:grid-cols-4 bg-white">
            ${overview('客户单位', p.customer)}
            ${overview('业务类别', p.category)}
            ${overview('项目负责人', p.manager)}
            ${overview('预算', p.budget)}
            ${overview('计划起止', `${fmtDate(p.planStart)} — ${fmtDate(p.planEnd)}`)}
            <div class="px-4 py-3">
              <div class="text-[11px] text-ink-faint">总体进度</div>
              <div class="mt-1.5 flex items-center gap-2">
                ${progressBar(p.progress, activeStage ? PHASE_META[activeStage.key].color : '#70AD47')}
                <span class="text-[13px] font-semibold text-ink">${p.progress}%</span>
              </div>
            </div>
            ${p.remark ? `<div class="col-span-2 md:col-span-4 border-t border-hair px-4 py-3"><span class="text-[11px] text-ink-faint">备注</span><div class="text-[13px] text-ink mt-0.5">${esc(p.remark)}</div></div>` : ''}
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
      </div>
    </div>
  </div>`;

  root.querySelector('[data-back]')?.addEventListener('click', () => {
    window.location.hash = '#/projects';
  });
}