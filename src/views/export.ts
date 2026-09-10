// 数据导出：Excel 项目清单 + 汇总报告
import { activeStageIndex, getProjects } from '../store';
import { PHASE_META } from '../data/types';
import { downloadText, fmtISO, toExcelXML } from '../lib';

function label(c: string): string {
  return c === 'tech' ? '技术支持' : c === 'dev' ? '开发' : c === 'sales' ? '销售' : '';
}

function priorityLabel(p: string): string {
  return p === 'urgent' ? '紧急' : p === 'high' ? '重要' : '普通';
}

/** 导出项目清单为 Excel（.xls） */
export function exportExcel(): void {
  const projects = getProjects();
  const header = [
    '项目编号',
    '项目名称',
    '客户',
    '业务类别',
    '项目负责人',
    '甲方对接人',
    '甲方电话',
    '我方对接人',
    '我方电话',
    '我方角色',
    '当前阶段',
    '总体进度%',
    '计划开始',
    '计划结束',
    '预算',
    '优先级',
  ];
  const rows: (string | number)[][] = projects.map(p => {
    const ai = activeStageIndex(p);
    const cur = p.stages[ai];
    return [
      p.code,
      p.name,
      p.customer,
      p.category,
      p.manager,
      p.contacts.a.name,
      p.contacts.a.tel,
      p.contacts.b.name,
      p.contacts.b.tel,
      p.contacts.b.role ? label(p.contacts.b.role) : '',
      cur ? PHASE_META[cur.key].name : '已完成',
      p.progress,
      fmtISO(p.planStart),
      fmtISO(p.planEnd),
      p.budget,
      priorityLabel(p.priority),
    ];
  });
  const xml = toExcelXML([header, ...rows]);
  downloadText(`项目清单_${fmtISO(new Date().toISOString())}.xls`, xml, 'application/vnd.ms-excel');
}

/** 汇总报告 HTML（下载 + 打印） */
export function exportReport(): void {
  const projects = getProjects();
  const inProgress = projects.filter(p => p.stages.some(s => s.status === 'active')).length;
  const done = projects.filter(p => p.stages[p.stages.length - 1].status === 'done').length;
  const body = projects
    .map(p => {
      const ai = activeStageIndex(p);
      const cur = p.stages[ai];
      const curName = cur ? PHASE_META[cur.key].name : '已完成';
      return `<tr>
        <td>${p.code}</td><td>${p.name}</td><td>${p.customer}</td>
        <td>${curName}</td><td>${p.progress}%</td>
        <td>${fmtISO(p.planStart)} — ${fmtISO(p.planEnd)}</td>
        <td>${priorityLabel(p.priority)}</td>
      </tr>`;
    })
    .join('');

  const html = `<html lang="zh-CN"><head><meta charset="utf-8">
<title>项目汇总报告</title>
<style>
body{font-family:"Microsoft YaHei",sans-serif;color:#2B3A4A;margin:32px;font-size:13px}
h1{font-size:20px;text-align:center;border-bottom:2px solid #5B9BD5;padding-bottom:12px}
.meta{text-align:center;color:#888;margin-bottom:24px;font-size:12px}
.cards{display:flex;gap:16px;margin:18px 0;flex-wrap:wrap}
.c{flex:1;min-width:140px;border:1px solid #E1E8F0;border-radius:8px;padding:14px;text-align:center}
.c .v{font-size:26px;font-weight:600;color:#5B9BD5}
.c .l{font-size:12px;color:#6B7A90;margin-top:4px}
table{width:100%;border-collapse:collapse;margin-top:12px}
th,td{border:1px solid #C9D8E8;padding:8px 10px;text-align:left}
th{background:#EAF3FB;font-size:12px}
</style></head><body>
<h1>IT 集成项目管理系统 · 项目汇总报告</h1>
<div class="meta">报告生成时间：${new Date().toLocaleString('zh-CN')} · 共 ${projects.length} 个项目</div>
<div class="cards">
  <div class="c"><div class="v">${projects.length}</div><div class="l">项目总数</div></div>
  <div class="c"><div class="v">${inProgress}</div><div class="l">进行中</div></div>
  <div class="c"><div class="v">${done}</div><div class="l">已验收</div></div>
  <div class="c"><div class="v">${projects.length - inProgress - done}</div><div class="l">其它</div></div>
</div>
<h2 style="font-size:15px;margin-top:24px">项目清单</h2>
<table><thead><tr>
  <th>编号</th><th>项目名称</th><th>客户</th><th>当前阶段</th><th>进度</th><th>计划周期</th><th>优先级</th>
</tr></thead><tbody>${body}</tbody></table>
<script>window.print ? '' : ''</script>
</body></html>`;

  // 新窗口打印预览
  const win = window.open('', '_blank');
  if (win) {
    win.document.write(html);
    win.document.close();
  } else {
    downloadText(`项目汇总报告_${fmtISO(new Date().toISOString())}.html`, html, 'text/html');
  }
}