// 个人中心：基本资料、头像、修改密码、电子签名、系统设置预留
import { changePassword, getAuthData, saveProfile, type Profile } from '../auth';
import { icon, toast } from '../ui';
import { renderSignatureManager } from './signature';

export function renderProfile(root: HTMLElement): void {
  const p: Profile = getAuthData().profile;
  root.innerHTML = `
  <div class="max-w-2xl space-y-4">
    <div class="card">
      <div class="card-title flex items-center gap-2">${icon('user', 16)} 基本信息</div>
      <div class="flex items-center gap-4 mb-5">
        <div id="avatarWrap" class="w-16 h-16 rounded-full bg-brand-light flex items-center justify-center overflow-hidden text-brand-deep text-[22px] font-semibold shrink-0 border border-line">
          ${p.avatar
            ? `<img src="${p.avatar}" alt="头像" class="w-full h-full object-cover" />`
            : `<span>${(p.name || '管').slice(0, 1)}</span>`}
        </div>
        <div>
          <label class="btn-ghost cursor-pointer inline-flex items-center gap-1.5 text-[12px]">
            ${icon('upload', 14)} 上传头像
            <input id="avatarInput" type="file" accept="image/*" class="hidden" />
          </label>
          <div class="text-[11px] text-ink-faint mt-1">支持本地图片，仅保存在本机浏览器</div>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-4">
        <label class="block">
          <span class="block text-[12px] text-ink-soft mb-1">姓名</span>
          <input id="pfName" class="input w-full" value="${esc(p.name)}" />
        </label>
        <label class="block">
          <span class="block text-[12px] text-ink-soft mb-1">手机号</span>
          <input id="pfPhone" class="input w-full" value="${esc(p.phone)}" placeholder="选填" />
        </label>
        <label class="block col-span-2">
          <span class="block text-[12px] text-ink-soft mb-1">邮箱</span>
          <input id="pfEmail" class="input w-full" value="${esc(p.email)}" placeholder="选填" />
        </label>
      </div>
      <div class="mt-4">
        <button id="pfSave" class="btn-primary" style="background:#5B9BD5">${icon('check', 14)} 保存资料</button>
      </div>
    </div>

    <div class="card">
      <div class="card-title flex items-center gap-2">${icon('lock', 16)} 修改密码</div>
      <div class="grid grid-cols-1 gap-3 max-w-sm">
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
      <div class="mt-4">
        <button id="pwdSave" class="btn" style="border-color:#5B9BD5;color:#5B9BD5">${icon('lock', 14)} 提交修改</button>
      </div>
    </div>

    <div class="card">
      <div class="card-title flex items-center gap-2">${icon('edit', 16)} 电子签名</div>
      <div id="sigManage"></div>
    </div>

    <div class="card">
      <div class="card-title flex items-center gap-2">${icon('settings', 16)} 系统设置</div>
      <div class="grid grid-cols-2 gap-4">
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
      <div class="text-[11px] text-ink-faint mt-2">主题与语言为预留项，当前版本固定为浅色 / 简体中文。</div>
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
