import { exec } from 'node:child_process';
import type { CustomWidgetData, MacroAction, MacroRunResult, WidgetPlugin } from './types.js';

const customWidgetRegistry = new Map<string, WidgetPlugin>();

/**
 * Register a custom community widget plugin at runtime.
 * Each widget is a self-contained data collector rendered on the connected desk panel.
 */
export function registerWidget(plugin: WidgetPlugin): void {
  if (!plugin.id || !plugin.title || typeof plugin.collect !== 'function') {
    throw new Error('WidgetPlugin requires id, title, and collect()');
  }
  customWidgetRegistry.set(plugin.id, plugin);
}

export function listRegisteredWidgets(): WidgetPlugin[] {
  return [...customWidgetRegistry.values()];
}

export function clearRegisteredWidgets(): void {
  customWidgetRegistry.clear();
}

export async function collectCustomWidgets(): Promise<CustomWidgetData[]> {
  const out: CustomWidgetData[] = [];
  for (const plugin of customWidgetRegistry.values()) {
    try {
      const data = await plugin.collect();
      out.push(data);
    } catch (err) {
      out.push({
        id: plugin.id,
        title: plugin.title,
        value: 'ERR',
        detail: err instanceof Error ? err.message : 'Widget failed',
        status: 'alert',
      });
    }
  }
  return out;
}

/**
 * Executes ONLY an explicitly allowlisted MacroAction declared in local config.
 * Arbitrary command strings are never accepted over the network.
 */
export function executeMacro(action: MacroAction, options: { demo?: boolean; defaultCwd?: string } = {}): Promise<MacroRunResult> {
  const started = Date.now();
  if (options.demo) {
    return Promise.resolve({
      id: action.id,
      label: action.label,
      ok: true,
      exitCode: 0,
      durationMs: 42,
      stdout: `[demo] Ran "${action.command}" successfully.`,
      stderr: '',
      timestamp: Date.now(),
    });
  }

  return new Promise((resolve) => {
    exec(
      action.command,
      {
        cwd: action.cwd ?? options.defaultCwd ?? process.cwd(),
        timeout: action.timeoutMs ?? 15_000,
        maxBuffer: 256 * 1024,
      },
      (error, stdout, stderr) => {
        const exitCode = error && typeof error.code === 'number' ? error.code : error ? 1 : 0;
        resolve({
          id: action.id,
          label: action.label,
          ok: !error,
          exitCode,
          durationMs: Math.max(1, Date.now() - started),
          stdout: String(stdout ?? '').trim().slice(0, 4000),
          stderr: String(stderr ?? '').trim().slice(0, 4000),
          timestamp: Date.now(),
        });
      },
    );
  });
}
