// 插件中心：真实启停（VS Code 风格）+ 扩展能力
import { esc, icon, toast } from '../ui';
import { PLUGIN_DEFS, isPluginEnabled, setPluginEnabled } from '../plugins/registry';

export function renderPlugins(root: HTMLElement): void {
  const cards = PLUGIN_DEFS.map(p => {
    const on = isPluginEnabled(p.id);
    return `<div class="card p-4 flex flex-col gap-3">
      <div class="flex items-start gap-2.5">
        <div class="w-9 h-9 rounded-lg flex items-center justify-center ${on ? 'bg-brand-light text-brand-deep' : 'bg-canvas/60 text-ink-faint'}">${icon(p.icon, 18)}</div>
        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-2">
            <span class="text-[13px] font-semibold text-ink">${esc(p.name)}</span>
            <span class="px-1 py-0.5 rounded bg-canvas/70 text-[10px] text-ink-faint font-mono">v${esc(p.version)}</span>
          </div>
          <p class="text-[12px] text-ink-soft leading-relaxed mt-1">${esc(p.desc)}</p>
        </div>
        <label class="shrink-0 relative inline-flex items-center cursor-pointer">
          <input type="checkbox" class="sr-only peer" data-plg-toggle="${p.id}" ${on ? 'checked' : ''}>
          <div class="w-9 h-5 bg-[#CBD6E0] rounded-full peer-checked:bg-brand peer-checked:after:translate-x-4 after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all"></div>
        </label>
      </div>
      <div class="flex items-center gap-2">
        <span class="text-[11px] ${on ? 'text-[#4A8A3A] bg-[#E8F3E4]' : 'text-ink-faint bg-canvas/60'} px-1.5 py-0.5 rounded font-medium">${on ? '已启用' : '已禁用'}</span>
        <div class="flex-1"></div>
        <button class="btn-ghost text-[12px] !px-2" data-plg-config="${p.id}">${icon('settings', 13)} 配置</button>
      </div>
    </div>`;
  }).join('');

  root.innerHTML = `
  <div class="max-w-[1000px] mx-auto space-y-4 view-enter">
    <div class="flex items-center gap-2 text-[15px] font-semibold text-ink">${icon('plug', 17)} 插件中心</div>
    <div class="card p-4 text-[12px] text-ink-soft leading-relaxed bg-brand-light/40 border-brand/20">
      <div class="font-semibold text-ink mb-1">启用 / 禁用（VS Code 扩展风格）</div>
      每个插件可独立开启或关闭：<b>启用</b> = 对应功能在工作台、项目详情、甘特中可见可用；<b>禁用</b> = 对应菜单/按钮/页面完全隐藏，像没装一样。状态保存在本机 localStorage，关闭浏览器后仍然保留。
    </div>
    <div class="card p-3 grid grid-cols-1 sm:grid-cols-2 gap-3">${cards}</div>
  </div>`;

  root.querySelectorAll<HTMLInputElement>('[data-plg-toggle]').forEach(chk => {
    chk.addEventListener('change', () => {
      const id = chk.getAttribute('data-plg-toggle')!;
      setPluginEnabled(id, chk.checked);
      const def = PLUGIN_DEFS.find(d => d.id === id);
      toast(`插件「${def?.name}」已${chk.checked ? '启用' : '禁用'}`, chk.checked ? 'success' : 'info');
    });
  });

  root.querySelectorAll<HTMLElement>('[data-plg-config]').forEach(btn => {
    btn.addEventListener('click', () => {
      toast('该插件的配置项在功能页面内可直接使用（插件中心为便捷入口）', 'info');
    });
  });
}