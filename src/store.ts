// 全局状态与 hash 路由
import { PROJECTS, TEMPLATES, TEAM } from './data/mock';
import type { Project, ProjectStage, Signature, TemplateDoc, TeamMember, TimeRecord } from './data/types';
import { PHASE_META } from './data/types';
import { diffDays, remindLevel, todayISO, presetSignature } from './lib';

// 可编辑状态：支持项目 / 成员 的增删改查
export const state = {
  projects: PROJECTS as Project[],
};

/** 数据变更后广播，main.ts 订阅后重渲染当前视图并持久化到后端 */
export function publish(): void {
  window.dispatchEvent(new CustomEvent('state:changed'));
}

export function getProjects(): Project[] {
  return state.projects;
}

export function getProject(id: string): Project | undefined {
  return state.projects.find(p => p.id === id);
}

// ---------- 项目 CRUD ----------
export function addProject(p: Project): void {
  state.projects.push(p);
  publish();
}
export function updateProject(id: string, patch: Partial<Project>): void {
  const i = state.projects.findIndex(p => p.id === id);
  if (i >= 0) {
    state.projects[i] = { ...state.projects[i], ...patch, id };
    publish();
  }
}
export function removeProject(id: string): void {
  state.projects = state.projects.filter(p => p.id !== id);
  publish();
}
export function updateStage(id: string, key: string, patch: Partial<ProjectStage>): void {
  const p = getProject(id);
  if (!p) return;
  const st = p.stages.find(s => s.key === key);
  if (!st) return;
  Object.assign(st, patch);
  publish();
}

let templateState: TemplateDoc[] = TEMPLATES.map(t => ({ ...t }));
export function getTemplates(): TemplateDoc[] {
  return templateState;
}
export function setTemplates(list: TemplateDoc[]): void {
  templateState = list.map(t => ({ ...t }));
}
export function updateTemplate(id: string, patch: Partial<TemplateDoc>): void {
  templateState = templateState.map(t => (t.id === id ? { ...t, ...patch } : t));
  publish();
}
export function addTemplate(tpl: TemplateDoc): void {
  templateState = [tpl, ...templateState];
  publish();
}
export function removeTemplate(id: string): void {
  templateState = templateState.filter(t => t.id !== id);
  publish();
}
/** 设为默认：同一时间仅一个默认模板 */
export function setDefaultTemplate(id: string): void {
  templateState = templateState.map(t => ({ ...t, isDefault: t.id === id }));
  publish();
}

// ---------- 电子签名 ----------
let sigState: Signature[] = [{
  id: 'sig_preset',
  name: '张启凡',
  dataURL: presetSignature('张启凡'),
  createdAt: new Date().toISOString().slice(0, 10),
  isDefault: true,
}];
export function getSignatures(): Signature[] {
  return sigState;
}
export function setSignatures(list: Signature[]): void {
  sigState = list.length ? list.map(s => ({ ...s })) : sigState;
}
export function addSignature(s: Signature): void {
  if (sigState.length === 0) s.isDefault = true;
  sigState.push(s);
  publish();
}
export function setDefaultSignature(id: string): void {
  sigState = sigState.map(s => ({ ...s, isDefault: s.id === id }));
  publish();
}
export function removeSignature(id: string): void {
  const idx = sigState.findIndex(s => s.id === id);
  if (idx < 0) return;
  const wasDefault = sigState[idx].isDefault === true;
  sigState = sigState.filter(s => s.id !== id);
  if (wasDefault && sigState.length) sigState[0].isDefault = true;
  publish();
}

// ---------- 工时记录（工时统计插件） ----------
let hourState: TimeRecord[] = [];
export function getHours(): TimeRecord[] {
  return hourState;
}
export function getProjectHours(projectId: string): TimeRecord[] {
  return hourState.filter(h => h.projectId === projectId);
}
export function addHour(r: TimeRecord): void {
  hourState.push(r);
  publish();
}
export function removeHour(id: string): void {
  hourState = hourState.filter(h => h.id !== id);
  publish();
}
export function setHours(list: TimeRecord[]): void {
  hourState = list.map(h => ({ ...h }));
}

const teamState: TeamMember[] = TEAM.slice();
export function getTeam(): TeamMember[] {
  return teamState;
}
// ---------- 团队成员 CRUD ----------
export function addTeamMember(m: TeamMember): void {
  teamState.push(m);
  publish();
}
export function updateTeamMember(id: string, patch: Partial<TeamMember>): void {
  const i = teamState.findIndex(m => m.id === id);
  if (i >= 0) {
    teamState[i] = { ...teamState[i], ...patch, id };
    publish();
  }
}
export function removeTeamMember(id: string): void {
  const i = teamState.findIndex(m => m.id === id);
  if (i >= 0) {
    teamState.splice(i, 1);
    publish();
  }
}

/** 用后端数据整体替换（启动时指定展示来源） */
export function setProjects(list: Project[]): void {
  state.projects = list;
}
export function setTeam(list: TeamMember[]): void {
  teamState.length = 0;
  teamState.push(...list);
}

export function activeStageIndex(p: Project): number {
  const idx = p.stages.findIndex(s => s.status === 'active');
  return idx === -1 ? p.stages.filter(s => s.status === 'done').length : idx;
}

export interface Route {
  view: string;
  projectId?: string;
  phase?: string;
}

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#\/?/, '');
  const parts = path.split('/').filter(Boolean);
  if (parts.length === 0) return { view: 'dashboard' };
  const view = parts[0];
  const projectId = parts[1];
  const phase = parts[2];
  return { view, projectId, phase };
}

export function navigate(path: string): void {
  window.location.hash = path;
}

/** 收集整个工作区 3 天窗口内的到期提醒 */
export interface ReminderItem {
  projectId: string;
  projectName: string;
  code: string;
  title: string;
  date: string;
  days: number;
  level: 'overdue' | 'urgent' | 'warning';
}

export function collectReminders(): ReminderItem[] {
  const items: ReminderItem[] = [];
  state.projects.forEach(p => {
    // 各阶段计划结束时间（未完成阶段）
    p.stages.forEach(s => {
      if (s.status === 'done') return;
      const days = diffDays(s.planEnd, todayISO());
      if (days <= 3) {
        items.push({
          projectId: p.id,
          projectName: p.name,
          code: p.code,
          title: `阶段「${PHASE_META[s.key].name}」计划到期`,
          date: s.planEnd,
          days,
          level: remindLevel(days),
        });
      }
    });
    // 项目整体计划结束
    const pdays = diffDays(p.planEnd, todayISO());
    if (pdays <= 3) {
      items.push({
        projectId: p.id,
        projectName: p.name,
        code: p.code,
        title: '项目整体计划到期',
        date: p.planEnd,
        days: pdays,
        level: remindLevel(pdays),
      });
    }
  });
  items.sort((a, b) => a.days - b.days);
  return items;
}

export function countAlerts(): { total: number; overdue: number; urgent: number; warning: number } {
  const items = collectReminders();
  return {
    total: items.length,
    overdue: items.filter(i => i.level === 'overdue').length,
    urgent: items.filter(i => i.level === 'urgent').length,
    warning: items.filter(i => i.level === 'warning').length,
  };
}