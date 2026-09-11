// 个人中心：基本资料、头像、修改密码、电子签名、系统设置预留
import { changePassword, getAuthData, saveProfile, type Profile } from '../auth';
import { icon, toast } from '../ui';
import { renderSignatureManager } from './signature';

export function renderProfile(root: HTMLElement): void {
  const a = getAuthData();
  const p: Profile = a.profile;
  const account = a.username || 'admin';
  root.innerHTML = `
  <div class="space-y-4 max-w-4xl">
    <!-- 顶部横幅 -->
    <div class="rounded-lg overflow-hidden border border-line shadow-sm">
      <div class="px-6 pt-6 pb-14 relative" style="background:linear-gradient(120deg,#5B9BD5 0%,#4A8BC2 55%,#3F7DB0 100%)">
        <div class="absolute inset-0 opacity-[0.12]" style="background-image:radial-gradient(circle at 88% 12%,#fff 0,transparent 42%),radial-gradient(circle at 12% 90%,#fff 0,transparent 38%)"></div>
        <div class="relative flex items-center gap-2 text-white/90 text-[13px]">
          ${icon('user', 15)} 个人中心
          <span class="text-white/50">/</span>
          <span class="text-white/70">账号与偏好设置</span>
        </div>
      </div>
      <div class="px-6 bg-white">
        <div class="flex flex-wrap items-end gap-4 -mt-9 pb-5">
          <div id="avatarWrap" class="w-20 h-20 rounded-full bg-brand-light flex items-center justify-center overflow-hidden text-brand-deep text-[30px] font-semibold shrink-0 border-4 border-white shadow-md ring-1 ring-line">
            ${p.avatar
              ? `<img src="${p.avatar}" alt="头像" class="w-full h-full object-cover" />`
              : `<span>${(p.name || '管').slice(0, 1)}</span>`}
          </div>
          <div class="flex-1 min-w-[180px] pb-1">
            <div class="flex items-center gap-2">
              <span class="text-[18px] font-semibold text-ink">${esc(p.name || '管理员')}</span>
              <span class="inline-block px-2 py-0.5 rounded-full text-[11px] font-medium" style="color:#588f3a;background:#e9f4df">已登录</span>
            </div>
            <div class="text-[12px] text-ink-faint mt-1 flex items-center gap-3">
              <span class="inline-flex items-center gap-1">${icon('user', 12)} 账号 ${esc(account)}</span>
              ${p.phone ? `<span class="inline-flex items-center gap-1">${icon('phone', 12)} ${esc(p.phone)}</span>` : ''}
            </div>
          </div>
          <div class="pb-1">
            <label class="btn-ghost cursor-pointer inline-flex items-center gap-1.5 text-[12px] border border-line bg-white">
              ${icon('upload', 14)} 更换头像
              <input id="avatarInput" type="file" accept="image/*" class="hidden" />
            </label>
            <div class="text-[11px] text-ink-faint mt-1 text-right">图片仅保存在本机浏览器</div>
          </div>
        </div>
      </div>
    </div>

    <!-- 基本信息 + 修改密码 -->
    <div class="grid lg:grid-cols-3 gap-4 items-start">
      <div class="card lg:col-span-2">
        <div class="card-title flex items-center gap-2">${icon('user', 16)} 基本信息</div>
        <p class="text-[12px] text-ink-faint -mt-2 mb-4">资料会同步显示在顶部导航栏与文档署名中。</p>
        <div class="grid sm:grid-cols-2 gap-4">
          <label class="block">
            <span class="block text-[12px] text-ink-soft mb-1">姓名</span>
            <input id="pfName" class="input w-full" value="${esc(p.name)}" />
          </label>
          <label class="block">
            <span class="block text-[12px] text-ink-soft mb-1">手机号</span>
            <input id="pfPhone" class="input w-full" value="${esc(p.phone)}" placeholder="选填" />
          </label>
          <label class="block sm:col-span-2">
            <span class="block text-[12px] text-ink-soft mb-1">邮箱</span>
            <input id="pfEmail" class="input w-full" value="${esc(p.email)}" placeholder="选填" />
          </label>
        </div>
        <div class="mt-5 pt-4 border-t border-line flex justify-end">
          <button id="pfSave" class="btn-primary inline-flex items-center gap-1.5">${icon('check', 14)} 保存资料</button>
        </div>
      </div>

      <div class="card">
        <div class="card-title flex items-center gap-2">${icon('lock', 16)} 修改密码</div>
        <p class="text-[12px] text-ink-faint -mt-2 mb-4">修改后下次登录生效。</p>
        <div class="space-y-3">
          <label class="block">
            <span class="block text-[12px] text-ink-soft mb-1">原密码</span>
            <input id="oldPwd" type="password" class="input w-full" autocomplete="current-password" />
          </label>
          <label class="block">
            <span class="block text-[12px] text-ink-soft mb-1">新密码</span>
            <input id="newPwd" type="password" class="input w-full" autocomplete="new-password" placeholder="至少 6 位" />
          </label>
          <label class="block">
            <span class="block text-[12px] text-ink-soft mb-1">确认新密码</span>
            <input id="newPwd2" type="password" class="input w-full" autocomplete="new-password" />
          </label>
        </div>
        <div class="mt-5 pt-4 border-t border-line flex justify-end">
          <button id="pwdSave" class="btn inline-flex items-center gap-1.5" style="border-color:#5B9BD5;color:#5B9BD5">${icon('lock', 14)} 提交修改</button>
        </div>
      </div>
    </div>

    <!-- 电子签名 -->
    <div class="card">
      <div class="card-title flex items-center gap-2">${icon('edit', 16)} 电子签名</div>
      <p class="text-[12px] text-ink-faint -mt-2 mb-4">用于文档签署栏，生成文档时通过 <span class="px-1 py-0.5 rounded bg-brand-light text-brand-deep">{签名}</span> 占位符自动插入。</p>
      <div id="sigManage"></div>
    </div>

    <!-- 系统设置 -->
    <div class="card">
      <div class="card-title flex items-center gap-2">${icon('settings', 16)} 系统设置</div>
      <div class="grid sm:grid-cols-2 gap-4">
        <label class="block">
          <span class="block text-[12px] text-ink-soft mb-1">主题</span>
          <select class="input w-full" disabled>
            <option>浅色主题</option>
          </select>
        </label>
        <label class="block">
          <span class="block text-[12px] text-ink-soft mb-1">语言</span>
          <select class="input w-full" disabled>
            <option>简体中文</option>
          </select>
        </label>
      </div>
      <div class="text-[11px] text-ink-faint mt-3 inline-flex items-center gap-1">${icon('settings', 12)} 主题与语言为预留项，当前版本固定为浅色 / 简体中文。</div>
    </div>
  </div>`;

  const val = (id: string): string => (root.querySelector(id) as HTMLInputElement | null)?.value.trim() ?? '';

  const sigWrap = root.querySelector('#sigManage') as HTMLElement | null;
  if (sigWrap) renderSignatureManager(sigWrap);

  const avatarInput = root.querySelector('#avatarInput') as HTMLInputElement | null;
  let avatar = p.avatar;
  avatarInput?.addEventListener('change', () => {
    const file = avatarInput.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      avatar = String(reader.result ?? '');
      const wrap = root.querySelector('#avatarWrap') as HTMLElement | null;
      if (wrap) wrap.innerHTML = `<img src="${avatar}" alt="头像" class="w-full h-full object-cover" />`;
    };
    reader.readAsDataURL(file);
  });

  root.querySelector('#pfSave')?.addEventListener('click', () => {
    saveProfile({ name: val('#pfName') || '管理员', phone: val('#pfPhone'), email: val('#pfEmail'), avatar });
    window.dispatchEvent(new Event('profile:changed'));
    toast('个人资料已保存', 'success');
  });

  root.querySelector('#pwdSave')?.addEventListener('click', () => {
    const oldPwd = val('#oldPwd');
    const newPwd = val('#newPwd');
    const newPwd2 = val('#newPwd2');
    if (newPwd !== newPwd2) {
      toast('两次输入的新密码不一致', 'warn');
      return;
    }
    const res = changePassword(oldPwd, newPwd);
    toast(res.msg, res.ok ? 'success' : 'warn');
    if (res.ok) {
      (root.querySelector('#oldPwd') as HTMLInputElement).value = '';
      (root.querySelector('#newPwd') as HTMLInputElement).value = '';
      (root.querySelector('#newPwd2') as HTMLInputElement).value = '';
    }
  });
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
