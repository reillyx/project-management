// 全局状态与 hash 路由
import { PROJECTS, TEMPLATES, TEAM } from './data/mock';
import type { Project, TemplateDoc, TeamMember } from './data/types';
import { PHASE_META } from './data/types';
import { diffDays, remindLevel, todayISO } from './lib';

// 可编辑状态：允许原型内直接修改（新增、编辑阶段等，本原型以展示为主）
export const state = {
  projects: PROJECTS as Project[],
};

export function getProjects(): Project[] {
  return state.projects;
}

export function getProject(id: string): Project | undefined {
  return state.projects.find(p => p.id === id);
}

export function getTemplates(): TemplateDoc[] {
  return TEMPLATES;
}

const teamState: TeamMember[] = TEAM.slice();
export function getTeam(): TeamMember[] {
  return teamState;
}
export function addTeamMember(m: TeamMember): void {
  teamState.push(m);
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