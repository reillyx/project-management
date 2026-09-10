// 系统设置：主题、数据目录、提醒开关、备份与恢复（原型演示）
import { esc, icon, toast } from '../ui';

interface SettingState {
  theme: string;
  fontSize: number;
  remind3: boolean;
  remind1: boolean;
  overrideRemind: boolean;
  confirmDelete: boolean;
}

export function renderSettings(root: HTMLElement): void {
  const s: SettingState = {
    theme: '#5B9BD5',
    fontSize: 13,
    remind3: true,
    remind1: true,
    overrideRemind: false,
    confirmDelete: true,
  };

  const section = (title: string, body: string) => `
    <div class="card overflow-hidden">
      <div class="px-4 py-3 border-b border-hair text-[14px] font-semibold text-ink flex items-center gap-2">${esc(title)}</div>
      <div class="p-4 space-y-3">${body}</div>
    </div>`;

  const row = (label: string, ctrl: string, hint = '') => `
    <div class="flex items-center justify-between gap-4 py-1.5">
      <div>
        <div class="text-[13px] font-medium text-ink">${esc(label)}</div>
        ${hint ? `<div class="text-[11px] text-ink-faint mt-0.5">${esc(hint)}</div>` : ''}
      </div>
      <div class="shrink-0">${ctrl}</div>
    </div>`;

  const sw = (id: string, on: boolean): string =>
    `<button data-toggle="${id}" class="sw w-9 h-5 rounded-full transition-colors relative" style="background:${on ? '#5B9BD5' : '#CCD4DD'}"><span class="absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all" style="left:${on ? '18px' : '2px'}"></span></button>`;

  root.innerHTML = `
  <div class="max-w-[1000px] mx-auto space-y-4 view-enter">
    <div class="flex items-center gap-2 text-[15px] font-semibold text-ink">${icon('settings', 17)} 系统设置</div>

    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div class="space-y-4">
        ${section(
          '界面与主题',
          `
          ${row(
            '品牌主色',
            `<input id="setColor" type="color" value="${s.theme}" class="w-10 h-8 rounded border border-line cursor-pointer" style="background:#fff" />`,
            '当前使用浅蓝 #5B9BD5，可预览其它色',
          )}
          ${row(
            '全局字号',
            `<div class="flex items-center gap-2"><span class="text-[12px] text-ink-soft">12</span><input id="setFs" type="range" min="12" max="16" value="${s.fontSize}" class="w-28 accent-[#5B9BD5]"/><span class="text-[12px] text-ink-soft" id="fsVal">${s.fontSize}px</span></div>`,
            '信息密集场景建议 12–13px',
          )}
          ${row(
            '界面布局',
            `<div class="text-[12px] text-ink-soft">左侧导航 + 右侧内容区</div>`,
          )}
        `,
        )}

        ${section(
          '到期提醒',
          `
          ${row('提前 3 天黄色预警', sw('remind3', s.remind3))}
          ${row('提前 1 天橙色预警', sw('remind1', s.remind1))}
          ${row('逾期红色预警', sw('ore', true))}
          ${row('允许标记“已处理”', sw('overrideRemind', s.overrideRemind), '处理后将不再重复提醒')}
        `,
        )}
      </div>

      <div class="space-y-4">
        ${section(
          '数据与存储',
          `
          <div class="grid grid-cols-2 gap-2 rounded-lg bg-canvas/60 p-3 text-[12px]">
            <div><div class="text-ink-faint">数据目录</div><div class="text-ink mt-0.5 font-medium">data/</div></div>
            <div><div class="text-ink-faint">主存储</div><div class="text-ink mt-0.5 font-medium">SQLite + JSON</div></div>
            <div><div class="text-ink-faint">应用形态</div><div class="text-ink mt-0.5 font-medium">单机本地</div></div>
            <div><div class="text-ink-faint">AI 协同</div><div class="text-ink mt-0.5 font-medium">读写 data/ 目录</div></div>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <button id="setBackup" class="btn justify-center">${icon('download', 14)} 一键备份</button>
            <button id="setRestore" class="btn justify-center">${icon('edit', 14)} 从备份恢复</button>
          </div>
          <div class="text-[11px] text-ink-faint">备份将整个 data/ 目录打包为 zip；恢复时导入该压缩包。</div>
        `,
        )}

        ${section(
          '通用',
          `
          ${row('删除前二次确认', sw('confirmDelete', s.confirmDelete))}
          ${row('便携分发（PyInstaller）', '<span class="badge inline-flex px-1.5 py-px rounded text-[11px]" style="color:#4A8A3A;background:#E8F3E4">已规划</span>')}
          ${row('插件化架构', '<span class="badge inline-flex px-1.5 py-px rounded text-[11px]" style="color:#3D74A8;background:#EAF3FB">内置插件中心</span>')}
        `,
        )}
      </div>
    </div>
  </div>`;

  root.querySelectorAll<HTMLElement>('[data-toggle]').forEach(btn => {
    btn.addEventListener('click', () => {
      const on = btn.style.background === 'rgb(91, 155, 213)' ? false : true;
      const bg = on ? '#5B9BD5' : '#CCD4DD';
      btn.style.background = bg;
      const knob = btn.querySelector('span');
      if (knob) knob.style.left = on ? '18px' : '2px';
    });
  });

  const fs = root.querySelector('#setFs') as HTMLInputElement | null;
  fs?.addEventListener('input', () => {
    const v = fs.value;
    const val = root.querySelector('#fsVal');
    if (val) val.textContent = `${v}px`;
  });

  root.querySelector('#setBackup')?.addEventListener('click', () => {
    toast('已备份至 data/backups/project-backup.zip');
  });
  root.querySelector('#setRestore')?.addEventListener('click', () => {
    toast('从备份恢复：data/backups 已就绪（原型演示）');
  });
}