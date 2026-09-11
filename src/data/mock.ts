import type {
  Project,
  ProjectStage,
  ProjectTask,
  FileEntry,
  TemplateDoc,
  TeamMember,
} from './types';
import { PHASE_KEYS, type PhaseKey, type StageStatus } from './types';
import { addDays, todayISO } from '../lib';

/** 团队成员库（可指派到任意项目） */
export const TEAM: TeamMember[] = [
  { id: 't1', name: '李源', roles: ['tech'], tel: '13800000001', email: 'liyuan@corp.com', dept: '技术部', note: '擅长网络/门禁实施' },
  { id: 't2', name: '郑云飞', roles: ['sales'], tel: '13800000002', email: 'zheng@corp.com', dept: '销售部', note: '区域销售' },
  { id: 't3', name: '汪洋', roles: ['dev'], tel: '13800000003', email: 'wangyang@corp.com', dept: '研发部', note: '二开与接口开发' },
  { id: 't4', name: '陈婷', roles: ['tech', 'dev'], tel: '13800000004', email: 'chenting@corp.com', dept: '技术部', note: '现场实施+二次开发' },
  { id: 't5', name: '张启凡', roles: ['pm'], tel: '13900000005', email: 'pm.zhang@corp.com', dept: '项目管理部', note: '项目经理（本机用户）' },
  { id: 't6', name: '王芳', roles: ['sales', 'pm'], tel: '13800000006', email: 'wangfang@corp.com', dept: '销售部', note: '' },
];

// 每阶段默认工期（天）
const PHASE_DAYS: Record<PhaseKey, number> = {
  initiate: 7,
  research: 15,
  solution: 10,
  dev: 30,
  deploy: 5,
  training: 4,
  trial: 20,
  accept: 5,
};

interface StageSeed {
  key: PhaseKey;
  status: StageStatus;
}

/** 根据阶段种子生成阶段数组（计划时间顺延） */
function buildStages(seeds: StageSeed[], anchor: string): ProjectStage[] {
  let cursor = anchor;
  return seeds.map(s => {
    const planStart = cursor;
    const planEnd = addDays(planStart, PHASE_DAYS[s.key] - 1);
    cursor = addDays(planEnd, 1);
    const stage: ProjectStage = {
      key: s.key,
      planStart,
      planEnd,
      status: s.status,
    };
    if (s.status === 'done') {
      stage.actualStart = planStart;
      stage.actualEnd = addDays(planStart, Math.max(1, PHASE_DAYS[s.key] - 2));
    } else if (s.status === 'active') {
      stage.actualStart = planStart;
    }
    return stage;
  });
}

const TASK_TEMPLATES: Record<PhaseKey, { name: string; days: number }[]> = {
  initiate: [
    { name: '现场勘察与需求采集', days: 3 },
    { name: '初步方案立项评审', days: 2 },
    { name: '签订项目任务书', days: 2 },
  ],
  research: [
    { name: '原系统资料收集', days: 5 },
    { name: '业务流程梳理', days: 5 },
    { name: '需求范围确认', days: 5 },
  ],
  solution: [
    { name: '整体方案设计', days: 4 },
    { name: '点位清单与设备选型', days: 3 },
    { name: '方案评审与修订', days: 3 },
  ],
  dev: [
    { name: '硬件到货与盘点', days: 5 },
    { name: '平台接口开发', days: 12 },
    { name: '现场设备安装调试', days: 10 },
    { name: '联调联试', days: 6 },
  ],
  deploy: [
    { name: '生产环境部署', days: 3 },
    { name: '配置与数据初始化', days: 2 },
  ],
  training: [
    { name: '操作手册编写', days: 2 },
    { name: '分批用户培训', days: 2 },
  ],
  trial: [
    { name: '试运行监控', days: 15 },
    { name: '问题收集与修复', days: 10 },
  ],
  accept: [
    { name: '验收材料整理', days: 3 },
    { name: '正式验收评审', days: 2 },
  ],
};

function buildTasks(stages: ProjectStage[]): ProjectTask[] {
  const tasks: ProjectTask[] = [];
  stages.forEach((st, i) => {
    const tpl = TASK_TEMPLATES[st.key] ?? [];
    tpl.forEach((t, j) => {
      const start = addDays(st.planStart, j === 0 ? 0 : j);
      const status: ProjectTask['status'] =
        st.status === 'done' ? 'done' : st.status === 'active' && j <= 1 ? 'doing' : 'todo';
      const progress =
        status === 'done' ? 100 : status === 'doing' ? (j === 0 ? 60 : 20) : 0;
      tasks.push({
        id: `${st.key}-${i}-${j}`,
        name: t.name,
        phase: st.key,
        owner: st.key === 'dev' || st.key === 'deploy' ? '开发-张伟' : '实施-李工',
        start,
        end: addDays(start, Math.max(1, t.days - 1)),
        status,
        progress,
        milestone: j === tpl.length - 1,
      });
    });
  });
  return tasks;
}

// 文件目录模板：阶段 -> 用途目录
export const USAGE_DIRS: Record<PhaseKey, string[]> = {
  initiate: ['立项材料', '会议纪要', '需求文档'],
  research: ['调研资料', '需求确认'],
  solution: ['方案文档', '点位清单', '评审记录'],
  dev: ['接口文档', '测试报告', '实施记录', '设备台账'],
  deploy: ['部署记录', '配置清单'],
  training: ['培训材料', '操作手册'],
  trial: ['试运行报告', '问题记录'],
  accept: ['验收资料', '竣工文档'],
};

const FILE_SCHEMAS: Record<PhaseKey, { folder: string; file: string; ext: string }[]> = {
  initiate: [
    { folder: '立项材料', file: '项目立项申请', ext: 'docx' },
    { folder: '会议纪要', file: '启动会会议纪要', ext: 'docx' },
    { folder: '需求文档', file: '需求规格说明书', ext: 'docx' },
  ],
  research: [
    { folder: '调研资料', file: '现场调研记录', ext: 'docx' },
    { folder: '需求确认', file: '需求确认单', ext: 'xlsx' },
  ],
  solution: [
    { folder: '方案文档', file: '系统建设方案', ext: 'docx' },
    { folder: '点位清单', file: '点位与设备清单', ext: 'xlsx' },
  ],
  dev: [
    { folder: '接口文档', file: '平台接口说明', ext: 'docx' },
    { folder: '测试报告', file: '功能测试报告', ext: 'docx' },
    { folder: '实施记录', file: '设备安装调试记录', ext: 'xlsx' },
  ],
  deploy: [
    { folder: '部署记录', file: '现场部署记录', ext: 'docx' },
    { folder: '配置清单', file: '系统配置清单', ext: 'xlsx' },
  ],
  training: [
    { folder: '培训材料', file: '用户培训手册', ext: 'docx' },
  ],
  trial: [
    { folder: '试运行报告', file: '试运行情况说明', ext: 'docx' },
  ],
  accept: [
    { folder: '验收资料', file: '项目验收单', ext: 'docx' },
    { folder: '竣工文档', file: '竣工资料', ext: 'docx' },
  ],
};

function fileSize(ext: string): string {
  const sizes = ['128KB', '2.4MB', '860KB', '1.1MB', '356KB', '4.2MB'];
  return sizes[Math.floor(Math.random() * sizes.length) % sizes.length] + (ext === 'docx' ? '' : '');
}

function fileFor(p: Project, i: number, fileName: string, ext: string, folder: string): FileEntry {
  return {
    id: `${p.id}-f${i}`,
    name: fileName,
    ext,
    size: `${Math.floor(80 + Math.random() * 4000)}KB`.replace('KB', ext === 'docx' ? 'KB' : 'KB'),
    updated: addDays(p.startDate, -(Math.floor(Math.random() * 30))),
  };
}

function buildFilesDir(p: Project): Record<string, Record<string, FileEntry[]>> {
  const dir: Record<string, Record<string, FileEntry[]>> = {};
  PHASE_KEYS.forEach(k => {
    const folders = USAGE_DIRS[k];
    dir[k] = {};
    const schemas = FILE_SCHEMAS[k] ?? [];
    // 早于当前推进阶段的阶段放文件，其余留空目录
    for (const folder of folders) {
      dir[k][folder] = [];
      const matched = schemas.filter(s => s.folder === folder);
      matched.forEach((s, j) => {
        dir[k][folder].push(
          fileFor({ ...p, id: `${p.id}-${k}-${folder}-${j}` }, j, s.file, s.ext, s.folder),
        );
      });
    }
  });
  return dir;
}

interface SeedDef {
  code: string;
  name: string;
  customer: string;
  category: string;
  manager: string;
  aName: string;
  aTel: string;
  bName: string;
  bTel: string;
  bRole: Project['contacts']['b']['role'];
  budget: string;
  priority: Project['priority'];
  stages: StageSeed[];
  remark?: string;
  level?: Project['level'];
  thirdParty?: Project['thirdParty'];
  deliverables?: string;
  contract?: Project['contract'];
  logs?: Project['logs'];
}

function h(seed: SeedDef, i: number, base: string): Project {
  const stages = buildStages(seed.stages, base);
  const tasks = buildTasks(stages);
  const planStart = stages[0].planStart;
  const planEnd = stages[stages.length - 1].planEnd;
  let done = 0;
  stages.forEach(s => {
    if (s.status === 'done') done++;
  });
  const progress = Math.round((done / PHASE_KEYS.length) * 100);
  const pick = (...ids: string[]): { id: string; name: string; tel: string }[] =>
    ids.flatMap(mid => {
      const m = TEAM.find(t => t.id === mid);
      return m ? [{ id: m.id, name: m.name, tel: m.tel }] : [];
    });
  const p: Project = {
    id: `p${i}`,
    code: seed.code,
    name: seed.name,
    customer: seed.customer,
    category: seed.category,
    manager: seed.manager,
    contacts: {
      a: { party: '甲方', name: seed.aName, tel: seed.aTel },
      b: { party: '乙方', name: seed.bName, tel: seed.bTel, role: seed.bRole },
    },
    clients: [{ id: 'clt1', name: seed.aName, tel: seed.aTel }],
    teamOf: { tech: pick('t1', 't4'), sales: pick('t2', 't6'), dev: pick('t3', 't4') },
    startDate: planStart,
    endDate: planEnd,
    progress,
    planStart,
    planEnd,
    stages,
    tasks,
    filesDir: {},
    priority: seed.priority,
    budget: seed.budget,
    remark: seed.remark,
    level: seed.level,
    thirdParty: seed.thirdParty,
    deliverables: seed.deliverables,
    contract: seed.contract,
    logs: seed.logs,
  };
  p.filesDir = buildFilesDir(p);
  return p;
}

export const PROJECTS: Project[] = [
  h(
    {
      code: 'IT-2026-001',
      name: '智慧城市视频监控二期扩容项目',
      customer: '市公共安全信息化中心',
      category: '智慧城市',
      manager: '张伟',
      aName: '王建军',
      aTel: '138-0013-8001',
      bName: '刘洋',
      bTel: '139-0102-5566',
      bRole: 'tech',
      budget: '¥ 268 万',
      priority: 'high',
      stages: [
        { key: 'initiate', status: 'done' },
        { key: 'research', status: 'done' },
        { key: 'solution', status: 'done' },
        { key: 'dev', status: 'active' },
        { key: 'deploy', status: 'pending' },
        { key: 'training', status: 'pending' },
        { key: 'trial', status: 'pending' },
        { key: 'accept', status: 'pending' },
      ],
      remark: '重点项目，涉及 320 个新增监控点位与 5 路平台对接。',
      level: 'A',
      thirdParty: 'yes',
      deliverables: '320 台高清摄像机、5 路平台对接服务、1 套存储阵列及网桥',
      contract: {
        no: 'HT-2026-0118',
        name: '智慧城市视频监控二期扩容项目合同',
        amount: '268 万',
        signDate: todayISO(-6),
        payment: '预付款 30% / 到货款 40% / 验收款 25% / 质保金 5%',
      },
      logs: [
        { time: todayISO(-6), action: '创建项目并关联合同 HT-2026-0118' },
        { time: todayISO(-4), action: '调研完成，形成需求确认清单' },
        { time: todayISO(-2), action: '方案评审通过，进入开发对接' },
      ],
    },
    1,
    todayISO(-6),
  ),
  h(
    {
      code: 'IT-2026-002',
      name: '数据中心机房改造升级项目',
      customer: '某集团信息科技部',
      category: '基础设施',
      manager: '李强',
      aName: '陈志远',
      aTel: '137-0055-6120',
      bName: '赵敏',
      bTel: '136-1122-3344',
      bRole: 'dev',
      budget: '¥ 153 万',
      priority: 'normal',
      stages: [
        { key: 'initiate', status: 'done' },
        { key: 'research', status: 'done' },
        { key: 'solution', status: 'done' },
        { key: 'dev', status: 'active' },
        { key: 'deploy', status: 'pending' },
        { key: 'training', status: 'pending' },
        { key: 'trial', status: 'pending' },
        { key: 'accept', status: 'pending' },
      ],
      level: 'B',
      thirdParty: 'no',
      deliverables: '机房基础改造、UPS 配电系统、动环监控系统部署',
      contract: {
        no: 'HT-2026-0032',
        name: '数据中心机房改造升级项目合同',
        amount: '153 万',
        signDate: todayISO(-20),
        payment: '预付款 40% / 验收款 55% / 质保金 5%',
      },
      logs: [
        { time: todayISO(-20), action: '创建项目并关联合同 HT-2026-0032' },
        { time: todayISO(-8), action: '巡检现场，完成现状摸底' },
      ],
    },
    2,
    todayISO(-20),
  ),
  h(
    {
      code: 'IT-2026-003',
      name: '园区一体机门禁考勤系统上线',
      customer: 'XX 高新产业园区管委会',
      category: '智慧园区',
      manager: '王芳',
      aName: '孙丽华',
      aTel: '135-0099-1823',
      bName: '周建国',
      bTel: '138-2233-8899',
      bRole: 'sales',
      budget: '¥ 86 万',
      priority: 'urgent',
      stages: [
        { key: 'initiate', status: 'done' },
        { key: 'research', status: 'done' },
        { key: 'solution', status: 'done' },
        { key: 'dev', status: 'done' },
        { key: 'deploy', status: 'done' },
        { key: 'training', status: 'active' },
        { key: 'trial', status: 'pending' },
        { key: 'accept', status: 'pending' },
      ],
      remark: '上线临近，培训与试运行窗口紧张，需重点关注。',
      level: 'A',
      thirdParty: 'no',
      deliverables: '48 台一体机门禁、考勤系统软件授权、现场调试',
      contract: {
        no: 'HT-2026-0096',
        name: '园区一体机门禁考勤系统采购与服务合同',
        amount: '86 万',
        signDate: todayISO(-42),
        payment: '预付款 50% / 验收款 50%',
      },
      logs: [
        { time: todayISO(-42), action: '创建项目并关联合同 HT-2026-0096' },
        { time: todayISO(-10), action: '部署完成，进入培训上线' },
      ],
    },
    3,
    todayISO(-42),
  ),
  h(
    {
      code: 'IT-2026-004',
      name: '城区银行网点安防联网工程',
      customer: '省农商银行安全保卫部',
      category: '金融安防',
      manager: '陈刚',
      aName: '吴主任',
      aTel: '139-0717-4028',
      bName: '杨帆',
      bTel: '136-3344-5566',
      bRole: 'tech',
      budget: '¥ 412 万',
      priority: 'high',
      stages: [
        { key: 'initiate', status: 'done' },
        { key: 'research', status: 'active' },
        { key: 'solution', status: 'pending' },
        { key: 'dev', status: 'pending' },
        { key: 'deploy', status: 'pending' },
        { key: 'training', status: 'pending' },
        { key: 'trial', status: 'pending' },
        { key: 'accept', status: 'pending' },
      ],
      remark: '对接银行内网 OA 与安保平台，需多次进场勘察。',
      level: 'A',
      thirdParty: 'yes',
      deliverables: '12 家网点安防设备供货与联网调试、监控中心大屏对接',
      contract: {
        no: 'HT-2026-0207',
        name: '城区银行网点安防联网工程合同',
        amount: '412 万',
        signDate: todayISO(-1),
        payment: '按项目里程碑分期支付',
      },
      logs: [
        { time: todayISO(-1), action: '创建项目并关联合同 HT-2026-0207' },
      ],
    },
    4,
    todayISO(-1),
  ),
  h(
    {
      code: 'IT-2025-088',
      name: '大型商超客流统计与分析平台',
      customer: '连锁商业集团数字化部',
      category: '商业分析',
      manager: '刘敏',
      aName: '何总',
      aTel: '136-0058-7743',
      bName: '郑晓',
      bTel: '139-5566-7788',
      bRole: 'dev',
      budget: '¥ 96 万',
      priority: 'high',
      stages: [
        { key: 'initiate', status: 'done' },
        { key: 'research', status: 'done' },
        { key: 'solution', status: 'done' },
        { key: 'dev', status: 'done' },
        { key: 'deploy', status: 'done' },
        { key: 'training', status: 'done' },
        { key: 'trial', status: 'active' },
        { key: 'accept', status: 'pending' },
      ],
      remark: '验收临近，存在逾期风险，需加速试运行收尾。',
      level: 'B',
      thirdParty: 'yes',
      deliverables: '客流统计平台软件、前端大屏、会员系统数据对接',
      contract: {
        no: 'HT-2025-0777',
        name: '商超客流统计与分析平台建设合同',
        amount: '96 万',
        signDate: todayISO(-75),
        payment: '预付款 30% / 上线款 50% / 验收款 20%',
      },
      logs: [
        { time: todayISO(-75), action: '创建项目并关联合同 HT-2025-0777' },
        { time: todayISO(-30), action: '平台正式上线，进入试运行' },
        { time: todayISO(-3), action: '试运行问题清单整理，推进验收' },
      ],
    },
    5,
    todayISO(-75),
  ),
];

// 文档模板库
export const TEMPLATES: TemplateDoc[] = [
  {
    id: 't1',
    name: '项目计划书',
    category: '立项类',
    desc: '覆盖项目背景、目标、范围、里程碑、资源计划与风险管理。',
    fields: ['项目名称', '客户', '项目经理', '计划起止时间', '预算', '需求范围'],
  },
  {
    id: 't2',
    name: '项目启动会会议纪要',
    category: '会议纪要',
    desc: '记录启动会参与人、决策事项、后续行动计划与责任分工。',
    fields: ['项目名称', '参会人', '会议日期', '决定事项'],
  },
  {
    id: 't3',
    name: '需求规格说明书',
    category: '需求类',
    desc: '详述业务需求、功能/非功能需求、边界与评审结论。',
    fields: ['项目名称', '客户', '调研人', '需求范围', '评审日期'],
  },
  {
    id: 't4',
    name: '系统建设方案模板',
    category: '方案类',
    desc: '总体架构、技术选型、部署拓扑、实施路径与资源配置。',
    fields: ['项目名称', '客户', '方案编制人', '版本', '编制日期'],
  },
  {
    id: 't5',
    name: '项目验收单',
    category: '验收类',
    desc: '验收范围、验收标准、验收结论、双方签字与意见栏。',
    fields: ['项目名称', '客户', '项目经理', '验收日期', '验收结论'],
  },
  {
    id: 't6',
    name: '会议纪要（通用）',
    category: '会议纪要',
    desc: '通用会议纪要模板，支持任意主题自动套用。',
    fields: ['项目名称', '会议主题', '参会人', '会议日期', '决定事项'],
  },
  {
    id: 't7',
    name: '测试报告模板',
    category: '测试类',
    desc: '测试环境、用例统计、缺陷统计、结论与遗留问题清单。',
    fields: ['项目名称', '测试人', '测试日期', '测试结论'],
  },
  {
    id: 't8',
    name: '培训签到表模板',
    category: '培训类',
    desc: '培训主题、时间、讲师、参训人签字栏。',
    fields: ['项目名称', '培训主题', '讲师', '培训日期'],
  },
];

// 二级目录用途（文件管理器展示）
export const USAGE_DIR_LIST: { stage: PhaseKey; folders: string[] }[] = PHASE_KEYS.map(k => ({
  stage: k,
  folders: USAGE_DIRS[k],
}));