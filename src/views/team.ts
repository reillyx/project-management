// 资源明细：团队成员库 + 产品/系统参数维护（后续各模块从这里取用）
import { addTeamMember, getProjects, getTeam, removeTeamMember, updateTeamMember } from '../store';
import { ROLE_META, type TeamMember } from '../data/types';
import {
  getResourceConfig,
  saveResourceConfig,
  type CatalogProduct,
} from '../data/resourceConfig';
import { esc, icon, toast } from '../ui';

export function renderTeam(root: HTMLElement): void {
  const members = getTeam();
  const projects = getProjects();

  const memberCard = (m: TeamMember): string => {
    const roleChips = m.roles
      .map(r =>
        ROLE_META[r]
          ? `<span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium text-white whitespace-nowrap" style="background:${ROLE_META[r].color}">${ROLE_META[r].label}</span>`
          : '',
      )
      .join('');
    const used = projects.filter(
      p => p.manager === m.name || p.contacts.b.name === m.name,
    ).length;
    return `
    <div class="card p-4" data-mid="${m.id}">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-full flex items-center justify-center text-white font-semibold text-[15px] shrink-0" style="background:#5B9BD5">${esc(
          m.name.slice(0, 1),
        )}</div>
        <div class="min-w-0">
          <div class="text-[14px] font-semibold text-ink">${esc(m.name)}</div>
          <div class="text-[11px] text-ink-faint mt-0.5">${esc(m.dept || '—')} · ${esc(m.email || '—')}</div>
        </div>
        <div class="ml-auto flex gap-1 flex-wrap justify-end">${roleChips}</div>
      </div>
      <div class="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-hair text-[12px]">
        <div><div class="text-[10px] text-ink-faint">手机号</div><div class="text-ink mt-0.5">${esc(m.tel || '—')}</div></div>
        <div><div class="text-[10px] text-ink-faint">参与项目</div><div class="text-ink mt-0.5">${used} 个</div></div>
      </div>
      ${m.note ? `<div class="text-[11px] text-ink-soft mt-2">${esc(m.note)}</div>` : ''}
      <div class="flex items-center gap-2 mt-3 pt-3 border-t border-hair">
        <button class="tm-edit btn flex-1 justify-center" data-mid="${m.id}">${icon('edit', 13)} 编辑</button>
        <button class="tm-del btn-ghost flex-1 justify-center" data-mid="${m.id}">删除</button>
      </div>
    </div>`;
  };

  // ---- 产品/系统参数 ----
  const cfg = getResourceConfig();
  const catalogRows = cfg.catalog
    .map(
      (c, i) => `
      <div class="flex items-center gap-2 px-3 py-2 border-b border-hair last:border-b-0" data-prod-idx="${i}">
        <div class="min-w-0 flex-1">
          <div class="text-[13px] font-medium text-ink">${esc(c.name)}</div>
          <div class="text-[11px] text-ink-faint mt-0.5">${esc(c.spec || '—')} · ${esc(c.qty || '—')}</div>
        </div>
        <span class="shrink-0 inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-brand-soft text-brand-deep">对接 ${esc(c.system || '—')}</span>
        <span class="shrink-0 inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-medium bg-[#EAF7E9] text-[#4A8BC2] max-w-[180px] truncate">集成 ${esc(c.integrate || '—')}</span>
        <button class="prod-edit btn-ghost px-2 shrink-0" data-prod-idx="${i}" title="编辑">${icon('edit', 13)}</button>
        <button class="prod-del btn-ghost px-2 shrink-0 text-[#C00000]" data-prod-idx="${i}" title="删除">${icon('x', 14)}</button>
      </div>`,
    )
    .join('');

  const sysChips = (list: string[], kind: 'sys' | 'int'): string =>
    list
      .map(
        (s, i) => `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-line text-[12px] text-ink-soft">
          ${esc(s)}
          <button class="rm-opt text-ink-faint hover:text-[#C00000]" data-kind="${kind}" data-opt-idx="${i}" title="移除">${icon('x', 12)}</button>
        </span>`,
      )
      .join('');

  root.innerHTML = `
  <div class="max-w-[1200px] mx-auto space-y-5 view-enter">
    <!-- 团队成员库 -->
    <div class="card p-4">
      <div class="flex items-center gap-3 flex-wrap">
        <div class="flex items-center gap-2 text-[15px] font-semibold text-ink">${icon('users', 17)} 团队成员库</div>
        <div class="flex-1"></div>
        <div class="input flex items-center gap-2 px-2.5 py-1.5 w-60">
          <span class="text-ink-faint">${icon('search', 14)}</span>
          <input id="teamSearch" class="outline-none text-[13px] w-full bg-transparent" placeholder="搜索成员 / 角色 / 部门" />
        </div>
        <button id="teamNew" class="btn-primary">${icon('plus', 14)} 新增成员</button>
      </div>
      <div class="flex items-center gap-1.5 text-[12px] text-ink-faint flex-wrap mt-3">
        <span class="font-medium text-ink-soft">角色图例：</span>
        ${(['tech', 'sales', 'dev', 'pm'] as const)
          .map(
            r =>
              `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] text-white" style="background:${ROLE_META[r].color}">${ROLE_META[r].label}</span>`,
          )
          .join('')}
        <span class="ml-auto">一个成员可参与多个项目，可在项目详情中统一指派</span>
      </div>
      <div id="teamGrid" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
        ${members.map(memberCard).join('')}
      </div>
    </div>

    <!-- 产品/系统参数 -->
    <div class="card p-4">
      <div class="flex items-center gap-2 text-[15px] font-semibold text-ink">
        ${icon('box', 17)} 产品 / 系统参数
        <span class="text-[11px] font-normal text-ink-faint">供项目「产品详情」选用，保存后全局生效</span>
      </div>

      <div class="mt-4">
        <div class="flex items-center gap-2 mb-2">
          <div class="text-[13px] font-medium text-ink">常用产品目录</div>
          <div class="flex-1"></div>
          <button id="prodNew" class="btn">${icon('plus', 13)} 新增产品</button>
        </div>
        <div class="border border-line rounded-lg overflow-hidden">${catalogRows || '<div class="px-4 py-8 text-center text-[12px] text-ink-faint">暂无产品目录</div>'}</div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5 pt-4 border-t border-hair">
        <div>
          <div class="flex items-center gap-2 mb-1.5">
            <span class="text-[13px] font-medium text-ink">对接系统版本</span>
            <span class="text-[11px] text-ink-faint">可多选，仅提供这些选项</span>
            <div class="flex-1"></div>
            <button class="add-opt btn-ghost text-brand-deep text-[12px]" data-kind="sys">${icon('plus', 12)} 添加</button>
          </div>
          <div class="flex flex-wrap gap-1.5">${sysChips(cfg.systems, 'sys') || '<span class="text-[12px] text-ink-faint">暂无</span>'}</div>
        </div>
        <div>
          <div class="flex items-center gap-2 mb-1.5">
            <span class="text-[13px] font-medium text-ink">集成系统</span>
            <span class="text-[11px] text-ink-faint">可多选</span>
            <div class="flex-1"></div>
            <button class="add-opt btn-ghost text-brand-deep text-[12px]" data-kind="int">${icon('plus', 12)} 添加</button>
          </div>
          <div class="flex flex-wrap gap-1.5">${sysChips(cfg.integrates, 'int') || '<span class="text-[12px] text-ink-faint">暂无</span>'}</div>
        </div>
      </div>
    </div>
  </div>`;

  // ===== 团队成员交互 =====
  const grid = root.querySelector('#teamGrid') as HTMLElement | null;
  const search = root.querySelector('#teamSearch') as HTMLInputElement | null;
  search?.addEventListener('input', () => {
    const q = (search.value || '').trim().toLowerCase();
    root.querySelectorAll<HTMLElement>('[data-mid]').forEach(el => {
      el.style.display = !q || (el.textContent || '').toLowerCase().includes(q) ? '' : 'none';
    });
  });
  root.querySelector('#teamNew')?.addEventListener('click', () => openMemberModal(root));
  root.querySelectorAll('.tm-edit').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-mid');
      const m = members.find(mm => mm.id === id);
      if (m) openMemberModal(root, m);
    });
  });
  root.querySelectorAll('.tm-del').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-mid');
      if (!id) return;
      const inProjects = getProjects().filter(pr => [pr.teamOf?.tech, pr.teamOf?.sales, pr.teamOf?.dev].some(arr => arr?.some(m => m.id === id)));
      let msg = '确定删除该成员吗？';
      if (inProjects.length) {
        const names = inProjects.slice(0, 5).map(x => x.name).join('、');
        msg = `确定删除该成员吗？该成员正在参与 ${inProjects.length} 个项目：${names}${inProjects.length > 5 ? ' 等' : ''}。删除后这些项目中的该成员将置灰显示。`;
      }
      if (id && window.confirm(msg)) {
        removeTeamMember(id);
        toast('成员已删除');
      }
    });
  });

  // ===== 产品/系统参数交互 =====
  const reloadCfg = (): void => {
    // 重新读取配置后渲染资源目录区（仅刷新本卡片）
    const card = root.querySelectorAll<HTMLElement>('.card')[1];
    if (card) card.remove();
    renderTeam(root);
  };
  // 自定义提示输入框
  const promptCfg = (msg: string, def = ''): string | null => {
    const v = window.prompt(msg, def);
    return v === null ? null : v.trim();
  };

  root.querySelector('#prodNew')?.addEventListener('click', () => openProductCfgModal(root, undefined, reloadCfg));
  root.querySelectorAll<HTMLElement>('[data-prod-idx]').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-prod-idx'));
      const c = getResourceConfig().catalog[idx];
      if (!c) return;
      if (btn.classList.contains('prod-del')) {
        const cfg2 = getResourceConfig();
        cfg2.catalog.splice(idx, 1);
        saveResourceConfig(cfg2);
        toast('产品已删除');
        renderTeam(root);
      } else if (btn.classList.contains('prod-edit')) {
        openProductCfgModal(root, c, reloadCfg);
      }
    });
  });
  root.querySelectorAll<HTMLElement>('.rm-opt').forEach(btn => {
    btn.addEventListener('click', () => {
      const kind = btn.getAttribute('data-kind');
      const idx = Number(btn.getAttribute('data-opt-idx'));
      const cfg2 = getResourceConfig();
      if (kind === 'sys' && cfg2.systems[idx]) cfg2.systems.splice(idx, 1);
      if (kind === 'int' && cfg2.integrates[idx]) cfg2.integrates.splice(idx, 1);
      saveResourceConfig(cfg2);
      renderTeam(root);
    });
  });
  root.querySelectorAll<HTMLElement>('.add-opt').forEach(btn => {
    btn.addEventListener('click', () => {
      const kind = btn.getAttribute('data-kind');
      const label = kind === 'sys' ? '对接系统版本' : '集成系统';
      const v = promptCfg(`添加新的${label}：`);
      if (!v) return;
      const cfg2 = getResourceConfig();
      if (kind === 'sys') { if (!cfg2.systems.includes(v)) cfg2.systems.push(v); }
      else { if (!cfg2.integrates.includes(v)) cfg2.integrates.push(v); }
      saveResourceConfig(cfg2);
      renderTeam(root);
    });
  });
}

/** 产品目录新增/编辑弹框 */
function openProductCfgModal(root: HTMLElement, c?: CatalogProduct, onSaved?: () => void): void {
  const bg = document.createElement('div');
  bg.className = 'modal-mask';
  bg.innerHTML = `
    <div class="bg-white rounded-lg w-[560px] max-w-full shadow-xl border border-line">
      <div class="flex items-center justify-between px-5 py-3.5 border-b border-hair">
        <div class="text-[15px] font-semibold text-ink">${icon('box', 16)} ${c ? '编辑产品' : '新增产品'}</div>
        <button class="modal-close btn-ghost">${icon('x', 16)}</button>
      </div>
      <div class="px-5 py-4 space-y-3.5 max-h-[70vh] overflow-auto">
        <div><label class="field-label block">产品/设备名称 *</label><input id="rc-name" class="input w-full" value="${c ? esc(c.name) : ''}" placeholder="如：智能印章一体机" /></div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="field-label block">规格/型号</label><input id="rc-spec" class="input w-full" value="${c ? esc(c.spec) : ''}" placeholder="如：YYZ-01" /></div>
          <div><label class="field-label block">数量</label><input id="rc-qty" class="input w-full" value="${c ? esc(c.qty) : ''}" placeholder="如：1 台" /></div>
        </div>
        <div>
          <label class="field-label block">对接系统（可多值，默认带出）</label>
          <div id="rc-sys-opts" class="flex flex-wrap gap-1.5 mt-1.5"></div>
        </div>
        <div>
          <label class="field-label block">集成系统（可多值，默认带出）</label>
          <div id="rc-int-opts" class="flex flex-wrap gap-1.5 mt-1.5"></div>
        </div>
      </div>
      <div class="flex justify-end gap-2 px-5 py-3.5 border-t border-hair bg-canvas/40 rounded-b-lg">
        <button class="modal-close btn">取消</button>
        <button id="rc-save" class="btn-primary">${c ? '保存修改' : '保存'}</button>
      </div>
    </div>`;
  document.body.appendChild(bg);
  bg.querySelectorAll('.modal-close').forEach(el => el.addEventListener('click', () => bg.remove()));

  const cur = getResourceConfig();
  const sysOptsBox = bg.querySelector('#rc-sys-opts') as HTMLElement;
  const intOptsBox = bg.querySelector('#rc-int-opts') as HTMLElement;
  const curSys = c ? c.system.split('/').map(s => s.trim()).filter(Boolean) : [];
  const curInt = c ? c.integrate.split('/').map(s => s.trim()).filter(Boolean) : [];
  const renderOpts = (box: HTMLElement, opts: string[], sel: string[], dataKey: string): void => {
    box.innerHTML = opts
      .map(
        (o) => `<button type="button" class="rc-chip px-2.5 py-1 rounded-md text-[12px] border transition-colors ${sel.includes(o) ? 'bg-brand text-white border-brand' : 'bg-white text-ink-soft border-line hover:border-brand'}" data-${dataKey}="${esc(o)}">${esc(o)}</button>`,
      )
      .join('');
    box.querySelectorAll<HTMLElement>('.rc-chip').forEach(b => {
      b.addEventListener('click', () => {
        const on = b.classList.contains('bg-brand');
        b.classList.toggle('bg-brand', !on);
        b.classList.toggle('text-white', !on);
        b.classList.toggle('border-brand', !on);
        b.classList.toggle('text-ink-soft', on);
        b.classList.toggle('border-line', on);
      });
    });
  };
  renderOpts(sysOptsBox, cur.systems, curSys, 'sys');
  renderOpts(intOptsBox, cur.integrates, curInt, 'int');

  bg.querySelector('#rc-save')?.addEventListener('click', () => {
    const name = ((bg.querySelector('#rc-name') as HTMLInputElement)?.value || '').trim();
    if (!name) { toast('请填写产品名称'); return; }
    const spec = ((bg.querySelector('#rc-spec') as HTMLInputElement)?.value || '').trim();
    const qty = ((bg.querySelector('#rc-qty') as HTMLInputElement)?.value || '').trim();
    const collect = (box: HTMLElement): string =>
      [...new Set(Array.from(box.querySelectorAll<HTMLElement>('.rc-chip.bg-brand')).map(b => b.getAttribute('data-sys') || b.getAttribute('data-int') || '').filter(Boolean))].join(' / ');
    const cfg2 = getResourceConfig();
    if (c) {
      const i = cfg2.catalog.findIndex(x => x.name === c.name);
      if (i >= 0) cfg2.catalog[i] = { name, spec, qty, system: collect(sysOptsBox), integrate: collect(intOptsBox) };
    } else {
      cfg2.catalog.push({ name, spec, qty, system: collect(sysOptsBox), integrate: collect(intOptsBox) });
    }
    saveResourceConfig(cfg2);
    bg.remove();
    toast('产品参数已保存');
    if (onSaved) onSaved();
  });
}

function openMemberModal(root: HTMLElement, m?: TeamMember): void {
  const bg = document.createElement('div');
  bg.className = 'modal-mask';
  bg.innerHTML = `
    <div class="bg-white rounded-lg w-[520px] max-w-full shadow-xl border border-line">
      <div class="flex items-center justify-between px-5 py-3.5 border-b border-hair">
        <div class="text-[15px] font-semibold text-ink">${icon('users', 16)} ${m ? '编辑成员' : '新增成员'}</div>
        <button class="modal-close btn-ghost">${icon('x', 16)}</button>
      </div>
      <div class="px-5 py-4 space-y-3.5 max-h-[70vh] overflow-auto">
        <label class="field-label block">姓名 *</label>
        <input id="tm-name" class="input w-full" value="${m ? esc(m.name) : ''}" placeholder="成员姓名" />
        <label class="field-label block">角色（可多选）</label>
        <div class="flex gap-2 flex-wrap" id="tm-roles">
          ${(['tech', 'sales', 'dev', 'pm'] as const)
            .map(
              r =>
                `<button class="tm-role px-2.5 py-1 rounded-md text-[12px] transition-colors" data-role="${r}" style="border:1px solid ${ROLE_META[r].color};color:${ROLE_META[r].color};background:${m && m.roles.includes(r) ? ROLE_META[r].color : '#fff'};color:${m && m.roles.includes(r) ? '#fff' : ''};">${ROLE_META[r].label}</button>`,
            )
            .join('')}
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="field-label block">手机号</label><input id="tm-tel" class="input w-full" value="${m ? esc(m.tel) : ''}" /></div>
          <div><label class="field-label block">邮箱</label><input id="tm-mail" class="input w-full" value="${m ? esc(m.email) : ''}" /></div>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div><label class="field-label block">所属部门</label><input id="tm-dept" class="input w-full" value="${m ? esc(m.dept) : ''}" /></div>
          <div><label class="field-label block">备注</label><input id="tm-note" class="input w-full" value="${m ? esc(m.note) : ''}" /></div>
        </div>
      </div>
      <div class="flex justify-end gap-2 px-5 py-3.5 border-t border-hair bg-canvas/40 rounded-b-lg">
        <button class="modal-close btn">取消</button>
        <button id="tm-save" class="btn-primary">${m ? '保存修改' : '保存'}</button>
      </div>
    </div>`;
  document.body.appendChild(bg);

  bg.querySelectorAll('.modal-close').forEach(el =>
    el.addEventListener('click', () => bg.remove()),
  );
  const roles: ('tech' | 'sales' | 'dev' | 'pm')[] = m ? [...m.roles] : [];
  bg.querySelectorAll<HTMLElement>('.tm-role').forEach(btn => {
    btn.addEventListener('click', () => {
      const r = btn.getAttribute('data-role') as 'tech' | 'sales' | 'dev' | 'pm';
      const i = roles.indexOf(r);
      if (i >= 0) roles.splice(i, 1);
      else roles.push(r);
      const c = ROLE_META[r].color;
      const on = roles.includes(r);
      btn.style.background = on ? c : '#fff';
      btn.style.color = on ? '#fff' : c;
    });
  });

  bg.querySelector('#tm-save')?.addEventListener('click', () => {
    const name = (bg.querySelector('#tm-name') as HTMLInputElement).value.trim();
    if (!name) {
      toast('请填写成员姓名');
      return;
    }
    if (!roles.length) {
      toast('请至少选择一个角色');
      return;
    }
    const tel = (bg.querySelector('#tm-tel') as HTMLInputElement).value.trim();
    const email = (bg.querySelector('#tm-mail') as HTMLInputElement).value.trim();
    const dept = (bg.querySelector('#tm-dept') as HTMLInputElement).value.trim();
    const note = (bg.querySelector('#tm-note') as HTMLInputElement).value.trim();
    const data = { name, roles, tel, email, dept, note };
    if (m) {
      updateTeamMember(m.id, data);
    } else {
      addTeamMember({ id: `t${Date.now()}`, ...data });
    }
    bg.remove();
    toast(m ? '已保存修改' : '已新增成员');
    renderTeam(root);
  });
}