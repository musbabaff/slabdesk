export { scanLocalAgents } from './agents.js';
export { createStarterConfig, DEFAULT_PORTS, defaultMacros, loadConfig, VALID_THEMES } from './config.js';
export { collectDevRadar, probeLocalPort } from './devradar.js';
export {
  clearRegisteredWidgets,
  collectCustomWidgets,
  executeMacro,
  listRegisteredWidgets,
  registerWidget,
} from './macros.js';
export { encodeQr, renderQrSvg, renderQrTerminal } from './qr.js';
export { startSlabDeskServer } from './server.js';
export type { RunningSlabDesk } from './server.js';
export { detectLanIp, TelemetryCollector } from './telemetry.js';
export type {
  AgentAlert,
  AgentSessionSummary,
  CustomWidgetData,
  DeskSnapshot,
  DevRadarSnapshot,
  MacroAction,
  MacroRunResult,
  PortStatus,
  RepoStatus,
  SlabDeskConfig,
  TelemetrySnapshot,
  ThemeId,
  WidgetPlugin,
} from './types.js';
export { renderDeskHtml, renderEinkHtml, renderManifest, renderStudioHtml } from './ui.js';
