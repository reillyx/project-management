// 浏览器通知：开启权限 + 每日上午 9 点自动推送到期任务提醒（页面运行期间轮询）
import { collectReminders, getSettings, saveSettings } from './store';

const NOTIFY_DONE_KEY = 'pm_notify_done'; // 记录当日已推送的日期，避免重复
const NOTIFY_SENT_KEY = 'pm_notify_sent'; // 记录当日已推送过的提醒 id 集

/** 浏览器是否支持 Notification */
export function notifySupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

/** 当前通知权限状态 */
export function notifyPermission(): NotificationPermission | 'unsupported' {
  if (!notifySupported()) return 'unsupported';
  return Notification.permission;
}

/**
 * 申请通知权限。
 * @returns true 表示已获得 granted 权限
 */
export async function requestNotifyPermission(): Promise<boolean> {
  if (!notifySupported()) return false;
  try {
    if (Notification.permission === 'granted') return true;
    const perm = await Notification.requestPermission();
    return perm === 'granted';
  } catch {
    return false;
  }
}

function isPushEnabled(): boolean {
  return getSettings().notifyEnabled === true && notifySupported() && Notification.permission === 'granted';
}

/** 构造本次要推送的提醒文案；返回 { id, title, body } 数组 */
function buildPayloads(): Array<{ id: string; title: string; body: string }> {
  const items = collectReminders();
  const out: Array<{ id: string; title: string; body: string }> = [];
  const pushFor = (it: (typeof items)[number], tag: string) => {
    if (it.days < 0) {
      out.push({ id: `${it.projectId}:${it.code}:overdue`, title: `项目预警：已逾期`, body: `「${it.projectName}」${it.title}，已逾期 ${-it.days} 天` });
    } else if (it.days === 0) {
      out.push({ id: `${it.projectId}:${it.code}:today`, title: `项目预警：今日到期`, body: `「${it.projectName}」${it.title}，今天到期` });
    } else if (it.days <= 3) {
      out.push({ id: `${it.projectId}:${it.code}:soon`, title: `项目预警：临近到期`, body: `「${it.projectName}」${it.title}，还有 ${it.days} 天到期` });
    }
  };
  items.forEach(it => pushFor(it, it.level));
  return out;
}

/** 立即推送一条通知 */
export function pushNow(title: string, body: string): void {
  if (!isPushEnabled()) return;
  try {
    new Notification(title, { body, tag: 'pm-reminder', icon: undefined });
  } catch {
    try { new Notification(title, { body }); } catch { /* noop */ }
  }
}

function iconForTag(tag: string): string {
  return tag === 'overdue' ? '🔴' : tag === 'today' ? '⚠️' : '⏰';
}

/** 每日一次：在目标时刻推送当天到期的提醒（幂等，同一提醒当天只推一次） */
function dailyCheck(): void {
  if (!isPushEnabled()) return;
  const now = new Date();
  const today = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  // 记录已推日期
  let doneDate = '';
  try { doneDate = localStorage.getItem(NOTIFY_DONE_KEY) ?? ''; } catch { /* noop */ }
  if (doneDate === today) return;

  const payloads = buildPayloads();
  const prevSent: string[] = [];
  try { prevSent.push(...(JSON.parse(localStorage.getItem(NOTIFY_SENT_KEY) ?? '[]') as string[])); } catch { /* noop */ }

  const fresh = payloads.filter(p => !prevSent.includes(p.id));
  fresh.forEach(p => {
    pushNow(`${iconForTag(p.id.endsWith('overdue') ? 'overdue' : p.id.endsWith('today') ? 'today' : 'soon')} ${p.title}`, p.body);
  });

  // 记录本次已推送的 id（避免重复），并标记当日完成
  try {
    localStorage.setItem(NOTIFY_SENT_KEY, JSON.stringify([...new Set([...prevSent, ...payloads.map(p => p.id)])]));
    localStorage.setItem(NOTIFY_DONE_KEY, today);
  } catch { /* noop */ }
}

/** 启动每日定时轮询（应用运行期间每分钟检查一次目标时刻，通常 09:00） */
export function startNotifyScheduler(): void {
  if (!notifySupported()) return;
  const tick = (): void => {
    const s = getSettings();
    const hour = typeof s.notifyHour === 'number' ? s.notifyHour : 9;
    const now = new Date();
    if (now.getHours() === hour && now.getMinutes() === 0) {
      dailyCheck();
    }
  };
  tick();
  window.setInterval(tick, 60_000);
}

/** 切换通知开关；首次开启时请求权限，返回是否成功开启 */
export async function setNotifyEnabled(on: boolean): Promise<{ opened: boolean; permission: string }> {
  if (!on) {
    saveSettings({ notifyEnabled: false });
    return { opened: false, permission: 'off' };
  }
  if (!notifySupported()) {
    return { opened: false, permission: 'unsupported' };
  }
  if (Notification.permission !== 'granted') {
    await requestNotifyPermission();
  }
  if (Notification.permission === 'granted') {
    saveSettings({ notifyEnabled: true });
    // 开启后立即补一次检查
    dailyCheck();
    return { opened: true, permission: 'granted' };
  }
  return { opened: false, permission: Notification.permission };
}