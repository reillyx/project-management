// 插件中心：插件化架构演示
import { esc, icon, toast } from '../ui';

const BUILTIN = [
  {
    name: '阶段推进引擎',
    desc: '管理 8 个标准阶段的状态流转与进度核算',
    builtin: true,
    icon: 'calendar',
  },
  {
    name: '文件树适配器',
    desc: '将对象存储/本地目录映射为「阶段→用途」二级目录',
    builtin: true,
    icon: 'folder',
  },
  {
    name: 'Word 生成器',
    desc: '模板引擎，按项目信息自动填充生成 Office 文档',
    builtin: true,
    icon: 'doc',
  },
  {
    name: '预警调度器',
    desc: '基于到期日的 3 天 / 1 天 / 逾期三级提醒',
    builtin: true,
    icon: 'bell',
  },
  {
    name: '数据导出器',
    desc: '导出 Excel 清单与 HTML 汇总报告',
    builtin: true,
    icon: 'export',
  },
];

const MARKET = [
  {
    name: '工时统计插件',
    desc: '按任务/人员汇总投入工时，输出周报（待安装）',
    icon: 'users',
  },
  {
    name: '甘特打印插件',
    desc: '将甘特图按 A3 纸张导出为 PDF（待安装）',
    icon: 'document',
  },
  {
    name: '客户门户同步',
    desc: '向甲方开放只读进度分享链接（待安装）',
    icon: 'plug',
  },
  {
    name: '多级审批流',
    desc: '为阶段变更接入多角色审批（待安装）',
    icon: 'settings',
  },
];

export function renderPlugins(root: HTMLElement): void {
  const builtinCards = BUILTIN.map(
    p => `<div class="card p-4 flex flex-col gap-2">
      <div class="flex items-center gap-2.5">
        <div class="w-9 h-9 rounded-lg flex items-center justify-center bg-brand-light text-brand-deep">${icon(p.icon, 18)}</div>
        <div class="min-w-0"><div class="text-[13px] font-semibold text-ink">${esc(p.name)}</div></div>
      </div>
      <div class="text-[12px] text-ink-soft leading-relaxed flex-1">${esc(p.desc)}</div>
      <div><span class="px-1.5 py-0.5 rounded bg-[#E8F3E4] text-[#4A8A3A] text-[10px] font-medium">已内置</span></div>
    </div>`,
  ).join('');

  const marketCards = MARKET.map(
    (p, i) => `<div class="card p-4 flex flex-col gap-2">
      <div class="flex items-center gap-2.5">
        <div class="w-9 h-9 rounded-lg flex items-center justify-center bg-brand-soft text-brand-deep">${icon(p.icon, 18)}</div>
        <div class="min-w-0"><div class="text-[13px] font-semibold text-ink">${esc(p.name)}</div></div>
      </div>
      <div class="text-[12px] text-ink-soft leading-relaxed flex-1">${esc(p.desc)}</div>
      <button class="plg-install btn justify-center" data-i="${i}">${icon('download', 13)} 安装</button>
    </div>`,
  ).join('');

  root.innerHTML = `
  <div class="max-w-[1000px] mx-auto space-y-4 view-enter">
    <div class="flex items-center gap-2 text-[15px] font-semibold text-ink">${icon('plug', 17)} 插件中心</div>
    <div class="card p-4 text-[12px] text-ink-soft leading-relaxed bg-brand-light/40 border-brand/20">
      <div class="font-semibold text-ink mb-1">插件化架构</div>
      系统核心（项目管理内核）与能力（文件存储、文档生成、预警、导出、可视化）通过统一插件接口解耦。
      未来迁移 PyQt6 桌面应用时，可将各插件封装为独立 Python 模块，仅替换渲染层，业务逻辑与数据模型保持复用。
    </div>

    <div class="card overflow-hidden">
      <div class="px-4 py-3 border-b border-hair text-[14px] font-semibold text-ink">已内置插件 <span class="text-[11px] font-normal text-ink-faint">${BUILTIN.length}</span></div>
      <div class="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">${builtinCards}</div>
    </div>

    <div class="card overflow-hidden">
      <div class="px-4 py-3 border-b border-hair text-[14px] font-semibold text-ink">插件市场 <span class="text-[11px] font-normal text-ink-faint">可扩展</span></div>
      <div class="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">${marketCards}</div>
    </div>
  </div>`;

  root.querySelectorAll<HTMLElement>('.plg-install').forEach(btn => {
    btn.addEventListener('click', () => {
      const i = Number(btn.getAttribute('data-i'));
      toast(`插件「${MARKET[i]?.name ?? ''}」安装请求已登记（原型演示）`, 'success');
    });
  });
}