export type ThemeId = 'dieter' | 'oled' | 'eink' | 'amber' | 'cockpit' | 'swiss';

export interface MacroAction {
  id: string;
  label: string;
  sublabel?: string;
  icon?: string;
  color?: 'accent' | 'green' | 'blue' | 'amber' | 'red' | 'neutral';
  command: string;
  cwd?: string;
  timeoutMs?: number;
}

export interface SlabDeskConfig {
  name: string;
  theme: ThemeId;
  port: number;
  host: string;
  pollIntervalMs: number;
  demo: boolean;
  portsToWatch: number[];
  reposToWatch: string[];
  macros: MacroAction[];
  widgets: string[];
}

export interface TelemetrySnapshot {
  timestamp: number;
  hostname: string;
  platform: string;
  arch: string;
  uptimeSec: number;
  cpuPercent: number;
  cpuCores: number[];
  cpuModel: string;
  memUsedBytes: number;
  memTotalBytes: number;
  memPercent: number;
  diskUsedBytes: number;
  diskTotalBytes: number;
  diskPercent: number;
  loadAvg: [number, number, number];
  lanIp: string;
  cpuHistory: number[];
  memHistory: number[];
}

export interface AgentSessionSummary {
  agent: 'claude-code' | 'codex' | 'cursor' | 'antigravity' | 'opencode';
  label: string;
  status: 'active' | 'waiting' | 'idle' | 'detected';
  project?: string;
  model?: string;
  tokensToday: number;
  estimatedUsdToday: number;
  lastActiveAt?: number;
  sessionsToday: number;
}

export interface AgentAlert {
  id: string;
  agent: string;
  title: string;
  message: string;
  level: 'info' | 'attention' | 'success' | 'error';
  timestamp: number;
}

export interface PortStatus {
  port: number;
  label: string;
  open: boolean;
  latencyMs?: number;
}

export interface RepoStatus {
  name: string;
  path: string;
  branch: string;
  dirtyCount: number;
  lastCommit: string;
}

export interface DevRadarSnapshot {
  ports: PortStatus[];
  repos: RepoStatus[];
}

export interface MacroRunResult {
  id: string;
  label: string;
  ok: boolean;
  exitCode: number;
  durationMs: number;
  stdout: string;
  stderr: string;
  timestamp: number;
}

export interface CustomWidgetData {
  id: string;
  title: string;
  value: string;
  detail?: string;
  status?: 'ok' | 'warn' | 'alert' | 'neutral';
}

export interface WidgetPlugin {
  id: string;
  title: string;
  collect: () => Promise<CustomWidgetData> | CustomWidgetData;
}

export interface DeskSnapshot {
  version: string;
  demo: boolean;
  theme: ThemeId;
  deskName: string;
  telemetry: TelemetrySnapshot;
  agents: AgentSessionSummary[];
  alerts: AgentAlert[];
  radar: DevRadarSnapshot;
  macros: Array<Pick<MacroAction, 'id' | 'label' | 'sublabel' | 'icon' | 'color'>>;
  customWidgets: CustomWidgetData[];
  lastMacroResult?: MacroRunResult;
}
