// 文档模板库：自动填充项目信息生成 Word
import { getProjects, getTemplates, updateTemplate } from '../store';
import type { Project, TemplateDoc } from '../data/types';
import { PHASE_META } from '../data/types';
import { downloadText, fmtISO, uid } from '../lib';
import { esc, icon } from '../ui';

export function renderTemplates(root: HTMLElement): void {
  const templates = getTemplates();
  const cats = Array.from(new Set(templates.map(t => t.category)));

  const catTabs = `<div class="flex items-center gap-1.5 flex-wrap">
    <button class="tpl-cat px-2.5 py-1 rounded-md text-[12px] bg-brand text-white border-transparent" style="border:1px solid transparent" data-cat="">全部</button>
    ${cats
      .map(
        c => `<button class="tpl-cat px-2.5 py-1 rounded-md text-[12px] text-ink-soft transition-colors hover:bg-brand-soft" data-cat="${c}" style="border:1px solid transparent">${c}</button>`,
      )
      .join('')}
  </div>`;

  const grid = (list: TemplateDoc[]) =>
    `<div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
      ${list
        .map(
          t => `
        <div class="card p-4 flex flex-col gap-2.5" data-tid="${t.id}">
          <div class="flex items-start gap-2.5">
            <div class="w-9 h-10 rounded flex items-center justify-center text-white text-[11px] font-semibold shrink-0" style="background:#3D74A8">${esc(t.category.slice(0, 2))}</div>
            <div class="min-w-0">
              <div class="text-[14px] font-semibold text-ink truncate">${esc(t.name)}</div>
              <div class="text-[10px] text-ink-faint mt-0.5">类别：${esc(t.category)}</div>
            </div>
          </div>
          <div class="text-[12px] text-ink-soft leading-relaxed flex-1">${esc(t.desc)}</div>
          <div>
            <div class="text-[10px] text-ink-faint mb-1">自动填充字段：</div>
            <div class="flex flex-wrap gap-1">${t.fields.map(f => `<span class="px-1.5 py-0.5 rounded bg-brand-light text-brand-deep text-[10px]">${esc(f)}</span>`).join('')}</div>
          </div>
          <div class="flex items-center gap-2 pt-1 border-t border-hair">
            <button class="tpl-view px-2 py-1 rounded text-[11px] border border-hair text-ink-soft transition-colors hover:border-brand hover:text-brand-deep" data-tid="${t.id}">${icon('doc', 13)} 预览 / 编辑</button>
            <button class="tpl-gen flex-1 btn-primary justify-center" data-tid="${t.id}">${icon('download', 14)} 生成 Word</button>
          </div>
        </div>`,
        )
        .join('')}
    </div>`;

  root.innerHTML = `
  <div class="max-w-[1200px] mx-auto space-y-4 view-enter">
    <div class="flex items-center gap-2 text-[15px] font-semibold text-ink">${icon('doc', 17)} 文档模板库</div>
    <div class="flex items-center justify-between gap-3 flex-wrap">
      <div>${catTabs}</div>
      <span class="text-[11px] text-ink-faint">模板将自动填充所选项目的对接人 / 计划 / 预算等信息</span>
    </div>
    <div id="tplGrid">${grid(templates)}</div>
  </div>`;

  root.querySelectorAll<HTMLElement>('.tpl-cat').forEach(el => {
    el.addEventListener('click', () => {
      root.querySelectorAll<HTMLElement>('.tpl-cat').forEach(b =>
        b.classList.remove('bg-brand', 'text-white', 'font-medium'),
      );
      el.classList.add('bg-brand', 'text-white', 'font-medium');
      const cat = el.getAttribute('data-cat');
      const list = cat ? templates.filter(t => t.category === cat) : templates;
      const gridEl = root.querySelector('#tplGrid');
      if (gridEl) gridEl.innerHTML = grid(list);
      bindGen(root);
    });
  });

  bindGen(root);
  bindPreview(root);
}

function bindPreview(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('.tpl-view').forEach(btn => {
    btn.addEventListener('click', () => {
      const tid = btn.getAttribute('data-tid');
      if (tid) openTplPreview(tid, root);
    });
  });
}

function bindGen(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('.tpl-gen').forEach(btn => {
    btn.addEventListener('click', () => {
      const tid = btn.getAttribute('data-tid');
      openGenModal(tid!, root);
    });
  });
}

function openGenModal(tid: string, root: HTMLElement): void {
  const tpl = getTemplates().find(t => t.id === tid);
  const projects = getProjects();
  if (!tpl) return;
  const bg = document.createElement('div');
  bg.className = 'modal-mask';
  bg.innerHTML = `
    <div class="bg-white rounded-lg w-[420px] max-w-full shadow-xl border border-line">
      <div class="flex items-center justify-between px-5 py-3.5 border-b border-hair">
        <div class="text-[15px] font-semibold text-ink">${icon('doc', 16)} 生成「${esc(tpl.name)}」</div>
        <button class="m-close btn-ghost">${icon('x', 16)}</button>
      </div>
      <div class="px-5 py-4 space-y-3">
        <div>
          <label class="field-label">选择项目</label>
          <select id="genProject" class="input w-full">${projects
            .map(pr => `<option value="${pr.id}">${esc(pr.name)}</option>`)
            .join('')}</select>
        </div>
        <div>
          <label class="field-label">文档标题</label>
          <input id="genTitle" class="input w-full" value="${esc(tpl.name)}" />
        </div>
        <div class="text-[11px] text-ink-faint bg-canvas/60 rounded-md p-2.5">
          将自动填充：${tpl.fields.join('、')}
        </div>
      </div>
      <div class="flex justify-end gap-2 px-5 py-3.5 border-t border-hair bg-canvas/40 rounded-b-lg">
        <button class="m-close btn">取消</button>
        <button id="genSubmit" class="btn-primary">${icon('download', 14)} 生成下载</button>
      </div>
    </div>`;
  document.body.appendChild(bg);
  const close = () => bg.remove();
  bg.querySelectorAll('.m-close').forEach(b => b.addEventListener('click', close));
  bg.addEventListener('click', e => {
    if (e.target === bg) close();
  });
  bg.querySelector('#genSubmit')?.addEventListener('click', () => {
    const pid = (bg.querySelector('#genProject') as HTMLSelectElement).value;
    const title = (bg.querySelector('#genTitle') as HTMLInputElement).value.trim() || tpl.name;
    const p = projects.find(pr => pr.id === pid);
    if (p) {
      generateWordDoc(p, tpl, title);
      close();
    }
  });
}

function generateWordDoc(p: Project, tpl: TemplateDoc, title: string): void {
  const contact = (party: '甲方' | '乙方') => {
    const c = party === '甲方' ? p.contacts.a : p.contacts.b;
    const role = c.role ? `（${PHASE_META && c.role === 'tech' ? '技术支持' : c.role === 'dev' ? '开发' : '销售'}）` : '';
    return `${c.name}${role}  ${c.tel}`;
  };
  const row = (k: string, v: string) =>
    `<tr><td style="width:140px;background:#F1F6FC;font-weight:600;padding:8px 10px;border:1px solid #C9D8E8">${k}</td><td style="padding:8px 10px;border:1px solid #C9D8E8">${v}</td></tr>`;
  const fields = {
    项目名称: p.name,
    项目编号: p.code,
    客户: p.customer,
    业务类别: p.category,
    项目负责人: p.manager,
    甲方对接人: contact('甲方'),
    我方对接人: contact('乙方'),
    计划起止: `${fmtISO(p.planStart)} 至 ${fmtISO(p.planEnd)}`,
    预算: p.budget,
    优先级: p.priority === 'urgent' ? '紧急' : p.priority === 'high' ? '重要' : '普通',
    总体进度: `${p.progress}%`,
  };
  const matched = tpl.fields.map((f) => fields[f as keyof typeof fields] ?? '——').join('、');
  const fillRows = Object.entries(fields)
    .filter(([k]) => tpl.fields.includes(k))
    .map(([k, v]) => row(k, v))
    .join('');
  // 补充占位行
  const extraRows = tpl.fields
    .filter(f => !fields[f as keyof typeof fields])
    .map(f => row(f, '＿＿＿＿＿＿＿＿'))
    .join('');

  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>${title}</title>
<style>body{font-family:"Microsoft YaHei",sans-serif;} h1{font-size:18pt;text-align:center;}</style>
</head><body>
<h1>${title}</h1>
<p style="text-align:center;color:#888">${p.customer} · ${p.code} · 生成日期 ${fmtISO(new Date().toISOString())}</p>
<table style="border-collapse:collapse;width:100%;font-size:11pt">${fillRows}${extraRows}</table>
<p style="margin-top:24px">说明：本模板共自动填充字段：${matched}</p>
</body></html>`;

  const stamp = uid('doc');
  downloadText(`${title}_${p.code}_${stamp}.doc`, html, 'application/msword');
}

/* ---------- 模板预览 / 编辑 ---------- */
function renderTplHtml(content: string): string {
  return content
    .split('\n')
    .map(line => {
      if (!line.trim()) return '';
      const h = esc(line).replace(/\{([^}]+)\}/g, (_m: string, g: string) => `<span class="tpl-ph">{${esc(g)}}</span>`);
      return `<p>${h}</p>`;
    })
    .join('');
}

function openTplPreview(tid: string, _root?: HTMLElement): void {
  const tpl = getTemplates().find(t => t.id === tid);
  if (!tpl) return;
  const content = tpl.content || tpl.fields.map(f => `{${f}}：`).join('\n');
  const bg = document.createElement('div');
  bg.className = 'modal-mask';
  bg.style.overflow = 'auto';
  bg.innerHTML = `
    <div class="tpl-sheet-card bg-white rounded-lg w-[740px] max-w-[94vw] mx-auto shadow-xl border border-line flex flex-col" style="max-height:92vh">
      <div class="flex items-center justify-between px-5 py-3 border-b border-hair shrink-0">
        <div class="flex items-center gap-2 text-[15px] font-semibold text-ink">${icon('doc', 16)} ${esc(tpl.name)}
          <span class="ml-1 text-[11px] font-normal text-ink-faint bg-canvas/70 px-2 py-0.5 rounded">${esc(tpl.category)}</span>
        </div>
        <div class="flex items-center gap-2">
          <button id="tplEditBtn" class="btn">${icon('edit', 14)} 编辑</button>
          <button class="tpl-close btn-ghost">${icon('x', 16)}</button>
        </div>
      </div>
      <div class="p-1 overflow-auto rounded-b-lg" id="tplBody">
        <div id="tplPrev" class="tpl-sheet">${renderTplHtml(content)}</div>
        <textarea id="tplEdit" class="hidden input w-full" style="min-height:64vh;line-height:1.8">${esc(content)}</textarea>
      </div>
      <div class="flex justify-end gap-2 px-5 py-3 border-t border-hair bg-canvas/40 shrink-0 rounded-b-lg">
        <button class="tpl-close btn">取消</button>
        <button id="tplSave" class="btn-primary hidden">${icon('check', 14)} 保存</button>
      </div>
    </div>`;
  document.body.appendChild(bg);

  const close = () => bg.remove();
  bg.querySelectorAll('.tpl-close').forEach(b => b.addEventListener('click', close));
  bg.addEventListener('click', e => { if (e.target === bg) close(); });

  const prevEl = bg.querySelector('#tplPrev') as HTMLElement;
  const editEl = bg.querySelector('#tplEdit') as HTMLTextAreaElement;
  const saveEl = bg.querySelector('#tplSave') as HTMLElement;
  const editBtn = bg.querySelector('#tplEditBtn') as HTMLElement;

  let editing = false;
  editBtn.addEventListener('click', () => {
    editing = !editing;
    const editingEl = bg.querySelector('#tplEdit') as HTMLTextAreaElement;
    if (editing) {
      editEl.value = editEl.value || tpl.content || tpl.fields.map(f => `{${f}}：`).join('\n');
      prevEl.classList.add('hidden');
      editingEl.classList.remove('hidden');
      saveEl.classList.remove('hidden');
      editBtn.innerHTML = `${icon('doc', 14)} 返回预览`;
    } else {
      prevEl.classList.remove('hidden');
      editingEl.classList.add('hidden');
      saveEl.classList.add('hidden');
      editBtn.innerHTML = `${icon('edit', 14)} 编辑`;
    }
  });
  saveEl.addEventListener('click', () => {
    updateTemplate(tid, { content: editEl.value });
    close();
  });
}