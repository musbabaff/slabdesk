import type { DeskSnapshot, ThemeId } from './types.js';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderManifest(deskName: string): string {
  return JSON.stringify(
    {
      name: `${deskName} — SlabDesk`,
      short_name: 'SlabDesk',
      display: 'standalone',
      orientation: 'any',
      background_color: '#111214',
      theme_color: '#ff4d00',
      start_url: '/',
    },
    null,
    2,
  );
}

/**
 * Pure-HTML / zero-JavaScript E-Ink mode for legacy Kindle, Kobo, and e-paper browsers.
 * Uses <meta http-equiv="refresh"> and crisp monochrome vector meters with zero animations.
 */
export function renderEinkHtml(snapshot: DeskSnapshot, token: string, refreshSec = 30): string {
  const t = snapshot.telemetry;
  const memGb = (t.memUsedBytes / 1024 ** 3).toFixed(1);
  const memTotGb = (t.memTotalBytes / 1024 ** 3).toFixed(0);
  const openPorts = snapshot.radar.ports.filter((p) => p.open);
  const bar = (pct: number) => {
    const w = Math.max(0, Math.min(100, pct));
    return `<div style="border:2px solid #000;height:18px;width:100%;background:#fff;"><div style="background:#000;height:100%;width:${w}%;"></div></div>`;
  };
  const nowStr = new Date(t.timestamp).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

  const agentRows =
    snapshot.agents.length === 0
      ? '<p style="margin:6px 0;">No local AI coding agents detected.</p>'
      : snapshot.agents
          .map(
            (a) =>
              `<tr><td style="padding:6px 4px;border-bottom:1px solid #000;"><strong>${escapeHtml(a.label)}</strong></td><td style="padding:6px 4px;border-bottom:1px solid #000;text-transform:uppercase;">${escapeHtml(a.status)}</td><td style="padding:6px 4px;border-bottom:1px solid #000;text-align:right;">${(a.tokensToday / 1000).toFixed(0)}k tok</td><td style="padding:6px 4px;border-bottom:1px solid #000;text-align:right;">$${a.estimatedUsdToday.toFixed(2)}</td></tr>`,
          )
          .join('');

  const repoRows = snapshot.radar.repos
    .map(
      (r) =>
        `<div style="margin:4px 0;"><strong>${escapeHtml(r.name)}</strong> [${escapeHtml(r.branch)}] ${r.dirtyCount > 0 ? `(${r.dirtyCount} modified)` : '(clean)'}</div>`,
    )
    .join('');

  const qs = token ? `?t=${encodeURIComponent(token)}` : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta http-equiv="refresh" content="${refreshSec}"/>
<title>${escapeHtml(snapshot.deskName)} — SlabDesk E-Ink</title>
</head>
<body style="margin:0;padding:18px;background:#fff;color:#000;font-family:Georgia,'Times New Roman',serif;max-width:760px;">
  <div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:3px solid #000;padding-bottom:8px;">
    <div>
      <div style="font-size:24px;font-weight:bold;letter-spacing:1px;">SLABDESK // ${escapeHtml(snapshot.deskName.toUpperCase())}</div>
      <div style="font-size:13px;font-family:monospace;">${escapeHtml(t.hostname)} · ${escapeHtml(t.lanIp)} · Auto-refresh ${refreshSec}s</div>
    </div>
    <div style="font-size:34px;font-weight:bold;font-family:monospace;">${nowStr}</div>
  </div>

  <table style="width:100%;border-collapse:collapse;margin-top:14px;font-family:monospace;">
    <tr>
      <td style="width:33%;padding-right:12px;vertical-align:top;">
        <div style="font-size:12px;">CPU LOAD</div>
        <div style="font-size:28px;font-weight:bold;">${t.cpuPercent}%</div>
        ${bar(t.cpuPercent)}
      </td>
      <td style="width:33%;padding:0 6px;vertical-align:top;">
        <div style="font-size:12px;">MEMORY (${memGb}/${memTotGb} GB)</div>
        <div style="font-size:28px;font-weight:bold;">${t.memPercent}%</div>
        ${bar(t.memPercent)}
      </td>
      <td style="width:33%;padding-left:12px;vertical-align:top;">
        <div style="font-size:12px;">STORAGE</div>
        <div style="font-size:28px;font-weight:bold;">${t.diskPercent}%</div>
        ${bar(t.diskPercent)}
      </td>
    </tr>
  </table>

  <div style="margin-top:18px;border-top:2px solid #000;padding-top:10px;">
    <div style="font-size:13px;font-weight:bold;font-family:monospace;letter-spacing:1px;">AI CODING AGENTS</div>
    <table style="width:100%;border-collapse:collapse;font-family:monospace;font-size:14px;margin-top:6px;">
      ${agentRows}
    </table>
  </div>

  <div style="margin-top:16px;border-top:2px solid #000;padding-top:10px;font-family:monospace;font-size:13px;">
    <div style="font-weight:bold;letter-spacing:1px;margin-bottom:6px;">DEV RADAR</div>
    <div>ACTIVE PORTS: ${openPorts.length > 0 ? openPorts.map((p) => `:${p.port} (${escapeHtml(p.label)})`).join(' · ') : 'None listening'}</div>
    ${repoRows}
  </div>

  <div style="margin-top:16px;font-family:monospace;font-size:11px;border-top:1px solid #000;padding-top:6px;">
    <a href="/${qs}" style="color:#000;">Interactive Mode</a> · Zero-JS Kindle E-Ink Mode
  </div>
</body>
</html>`;
}

export function renderStudioHtml(options: {
  deskName: string;
  pairUrl: string;
  einkUrl: string;
  pin: string;
  qrSvg: string;
}): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>SlabDesk Pairing Studio — ${escapeHtml(options.deskName)}</title>
<style>
  :root { --bg:#121316; --panel:#1b1d22; --line:#2d3139; --ink:#f3f4f6; --muted:#9aa3b2; --accent:#ff4d00; }
  * { box-sizing:border-box; }
  body { margin:0; min-height:100vh; background:var(--bg); color:var(--ink); font-family:ui-sans-serif,system-ui,-apple-system,sans-serif; display:grid; place-items:center; padding:24px; }
  .card { max-width:860px; width:100%; background:var(--panel); border:1px solid var(--line); border-radius:20px; padding:28px; display:grid; grid-template-columns:280px 1fr; gap:28px; box-shadow:0 24px 60px rgba(0,0,0,.45); }
  @media (max-width:720px){ .card { grid-template-columns:1fr; } }
  .qr { background:#fff; border-radius:16px; padding:14px; display:grid; place-items:center; }
  .qr svg { width:100%; height:auto; display:block; }
  .badge { display:inline-block; font-family:ui-monospace,monospace; font-size:11px; letter-spacing:.12em; text-transform:uppercase; color:#fff; background:var(--accent); padding:4px 10px; border-radius:999px; font-weight:700; }
  h1 { margin:12px 0 6px; font-size:28px; letter-spacing:-.02em; }
  p { color:var(--muted); line-height:1.55; margin:0 0 16px; }
  .row { background:#111317; border:1px solid var(--line); border-radius:12px; padding:12px 14px; margin-bottom:10px; font-family:ui-monospace,monospace; font-size:13px; word-break:break-all; }
  .row span { display:block; color:var(--muted); font-size:11px; margin-bottom:4px; text-transform:uppercase; letter-spacing:.08em; }
  .btns { display:flex; flex-wrap:wrap; gap:10px; margin-top:16px; }
  a.btn { text-decoration:none; background:var(--accent); color:#fff; font-weight:700; padding:10px 16px; border-radius:10px; font-size:14px; }
  a.btn.sec { background:#272b34; color:var(--ink); }
</style>
</head>
<body>
  <div class="card">
    <div class="qr">${options.qrSvg}</div>
    <div>
      <span class="badge">SlabDesk Local Pair</span>
      <h1>Scan with any phone, iPad, or Kindle</h1>
      <p>No app install, no APK, no cloud account. Connect your old device to the same Wi-Fi network and point its camera at the QR code.</p>
      <div class="row"><span>Interactive Deck URL</span>${escapeHtml(options.pairUrl)}</div>
      <div class="row"><span>Zero-JS Kindle / E-Ink URL</span>${escapeHtml(options.einkUrl)}</div>
      <div class="row"><span>Session Pairing PIN</span>${escapeHtml(options.pin)}</div>
      <div class="btns">
        <a class="btn" href="${escapeHtml(options.pairUrl)}">Open Deck Here</a>
        <a class="btn sec" href="${escapeHtml(options.einkUrl)}">Preview E-Ink Mode</a>
      </div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Renders the full tactile Hardware Desk Panel PWA (6 themes, live SSE telemetry,
 * AI Agent HUD, Dev Radar, Macro Deck with physical press feedback, Pomodoro,
 * Wake Lock, and Web Audio switch clicks / agent chimes).
 */
export function renderDeskHtml(options: {
  initialSnapshot: DeskSnapshot;
  token: string;
  initialTheme?: ThemeId;
}): string {
  const theme = options.initialTheme ?? options.initialSnapshot.theme ?? 'dieter';
  const safeInitial = JSON.stringify(options.initialSnapshot).replaceAll('</', '<\\/');
  const safeToken = JSON.stringify(options.token);

  return `<!DOCTYPE html>
<html lang="en" data-theme="${escapeHtml(theme)}">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no"/>
<meta name="apple-mobile-web-app-capable" content="yes"/>
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"/>
<meta name="theme-color" content="#111214"/>
<link rel="manifest" href="/manifest.webmanifest"/>
<title>${escapeHtml(options.initialSnapshot.deskName)} — SlabDesk</title>
<style>
  :root, [data-theme="dieter"] {
    --bg: #e7e3db; --chassis: #f2efe9; --card: #faf8f4; --recess: #dfdad0;
    --line: #cfc9bd; --ink: #181818; --muted: #68645c;
    --accent: #ff4d00; --ok: #138a4b; --warn: #d97706; --bad: #d92626; --blue: #1d5fd6;
    --key-bg: linear-gradient(180deg, #ffffff 0%, #eae6de 100%);
    --key-shadow: 0 4px 0 #bfb8ab, 0 6px 12px rgba(0,0,0,.12);
    --key-pressed: 0 1px 0 #bfb8ab, 0 2px 4px rgba(0,0,0,.12);
    --radius: 16px;
  }
  [data-theme="oled"] {
    --bg: #000000; --chassis: #050507; --card: #0c0d10; --recess: #14161b;
    --line: #23262f; --ink: #f3f5f8; --muted: #7c8596;
    --accent: #ff571a; --ok: #22c55e; --warn: #f59e0b; --bad: #ef4444; --blue: #38bdf8;
    --key-bg: linear-gradient(180deg, #1b1e25 0%, #111318 100%);
    --key-shadow: 0 4px 0 #040507, inset 0 1px 0 rgba(255,255,255,.07);
    --key-pressed: 0 1px 0 #040507;
    --radius: 16px;
  }
  [data-theme="eink"] {
    --bg: #ffffff; --chassis: #ffffff; --card: #ffffff; --recess: #f2f2f2;
    --line: #111111; --ink: #000000; --muted: #333333;
    --accent: #000000; --ok: #000000; --warn: #000000; --bad: #000000; --blue: #000000;
    --key-bg: #ffffff; --key-shadow: 3px 3px 0 #000000; --key-pressed: 1px 1px 0 #000000;
    --radius: 4px;
  }
  [data-theme="amber"] {
    --bg: #110b02; --chassis: #170f03; --card: #1f1404; --recess: #2b1c06;
    --line: #5a3c0c; --ink: #ffb000; --muted: #b07a14;
    --accent: #ffcf40; --ok: #ffb000; --warn: #ff8c00; --bad: #ff4500; --blue: #ffd27d;
    --key-bg: linear-gradient(180deg, #2b1c06 0%, #1d1203 100%);
    --key-shadow: 0 4px 0 #090500, inset 0 1px 0 rgba(255,176,0,.2);
    --key-pressed: 0 1px 0 #090500;
    --radius: 10px;
  }
  [data-theme="cockpit"] {
    --bg: #070d14; --chassis: #0b141f; --card: #101c2b; --recess: #08111b;
    --line: #1e344d; --ink: #e2f1ff; --muted: #6f90b2;
    --accent: #00e5ff; --ok: #2ef2a5; --warn: #ffc845; --bad: #ff4d6d; --blue: #4ea8ff;
    --key-bg: linear-gradient(180deg, #16273b 0%, #0e1a28 100%);
    --key-shadow: 0 4px 0 #050a10, inset 0 1px 0 rgba(0,229,255,.15);
    --key-pressed: 0 1px 0 #050a10;
    --radius: 12px;
  }
  [data-theme="swiss"] {
    --bg: #f5f5f5; --chassis: #ffffff; --card: #ffffff; --recess: #efefef;
    --line: #1a1a1a; --ink: #111111; --muted: #555555;
    --accent: #e11d48; --ok: #059669; --warn: #d97706; --bad: #dc2626; --blue: #2563eb;
    --key-bg: #ffffff; --key-shadow: 0 3px 0 #1a1a1a; --key-pressed: 0 1px 0 #1a1a1a;
    --radius: 8px;
  }

  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html, body { margin: 0; padding: 0; background: var(--bg); color: var(--ink); font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; min-height: 100vh; }
  .mono { font-family: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace; }
  .shell { max-width: 1280px; margin: 0 auto; padding: max(12px, env(safe-area-inset-top)) 14px max(16px, env(safe-area-inset-bottom)); transition: transform .6s ease; }

  .topbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 14px; background: var(--card); border: 1.5px solid var(--line); border-radius: var(--radius); margin-bottom: 12px; }
  .brand { display: flex; align-items: center; gap: 10px; }
  .led { width: 10px; height: 10px; border-radius: 50%; background: var(--ok); box-shadow: 0 0 8px var(--ok); }
  .led.off { background: var(--bad); box-shadow: 0 0 8px var(--bad); }
  .brand-title { font-weight: 800; letter-spacing: .08em; font-size: 13px; text-transform: uppercase; }
  .brand-sub { font-size: 11px; color: var(--muted); }
  .controls { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .pill { appearance: none; border: 1.5px solid var(--line); background: var(--recess); color: var(--ink); border-radius: 999px; padding: 5px 10px; font-size: 11px; font-weight: 700; cursor: pointer; font-family: inherit; }
  .pill.active { background: var(--accent); color: #fff; border-color: var(--accent); }
  [data-theme="eink"] .pill.active { background: #000; color: #fff; border-color: #000; }
  .clock { font-size: 20px; font-weight: 800; letter-spacing: .04em; padding: 0 6px; }

  .alert-banner { display: none; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px; border-radius: var(--radius); background: var(--accent); color: #fff; font-weight: 700; margin-bottom: 12px; animation: pulse 1.6s ease-in-out infinite; }
  .alert-banner.show { display: flex; }
  [data-theme="eink"] .alert-banner { animation: none; background: #000; color: #fff; }
  @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: .82; } }

  .grid { display: grid; grid-template-columns: repeat(12, 1fr); gap: 12px; }
  .card { background: var(--card); border: 1.5px solid var(--line); border-radius: var(--radius); padding: 14px; display: flex; flex-direction: column; gap: 10px; }
  .span-4 { grid-column: span 4; }
  .span-5 { grid-column: span 5; }
  .span-6 { grid-column: span 6; }
  .span-7 { grid-column: span 7; }
  .span-8 { grid-column: span 8; }
  .span-12 { grid-column: span 12; }
  @media (max-width: 900px) { .span-4, .span-5, .span-6, .span-7, .span-8 { grid-column: span 6; } }
  @media (max-width: 600px) { .span-4, .span-5, .span-6, .span-7, .span-8, .span-12 { grid-column: span 12; } }

  .card-hd { display: flex; align-items: center; justify-content: space-between; font-size: 11px; font-weight: 800; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
  .big-val { font-size: 36px; font-weight: 800; line-height: 1; letter-spacing: -.03em; }
  .sub-meta { font-size: 12px; color: var(--muted); }

  .meters { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .meter { background: var(--recess); border: 1px solid var(--line); border-radius: 12px; padding: 10px; }
  .bar-track { height: 7px; border-radius: 99px; background: var(--chassis); overflow: hidden; margin-top: 8px; border: 1px solid var(--line); }
  .bar-fill { height: 100%; background: var(--accent); border-radius: 99px; transition: width .35s ease; }
  .bar-fill.ok { background: var(--ok); }
  .bar-fill.blue { background: var(--blue); }

  .cores { display: flex; align-items: flex-end; gap: 4px; height: 42px; padding: 6px; background: var(--recess); border-radius: 10px; border: 1px solid var(--line); }
  .core-bar { flex: 1; background: var(--accent); border-radius: 3px 3px 0 0; min-height: 4px; transition: height .35s ease; }

  .spark { width: 100%; height: 48px; display: block; background: var(--recess); border-radius: 10px; border: 1px solid var(--line); }

  .agent-list { display: flex; flex-direction: column; gap: 8px; }
  .agent-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px; background: var(--recess); border: 1px solid var(--line); border-radius: 12px; }
  .agent-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
  .dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; background: var(--muted); }
  .dot.active { background: var(--ok); box-shadow: 0 0 8px var(--ok); }
  .dot.waiting { background: var(--accent); box-shadow: 0 0 10px var(--accent); }
  .agent-name { font-weight: 700; font-size: 14px; }
  .agent-sub { font-size: 11px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 220px; }
  .agent-right { text-align: right; flex-shrink: 0; }
  .agent-tok { font-weight: 700; font-size: 13px; }
  .agent-status { font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); }

  .ports { display: flex; flex-wrap: wrap; gap: 6px; }
  .port-chip { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; background: var(--recess); border: 1px solid var(--line); color: var(--muted); }
  .port-chip.open { color: var(--ink); border-color: var(--ok); }
  .port-chip.open .pdot { background: var(--ok); box-shadow: 0 0 6px var(--ok); }
  .pdot { width: 7px; height: 7px; border-radius: 50%; background: var(--line); }

  .repo-item { padding: 9px 11px; background: var(--recess); border: 1px solid var(--line); border-radius: 10px; font-size: 12px; }
  .repo-top { display: flex; justify-content: space-between; align-items: center; font-weight: 700; margin-bottom: 3px; }
  .dirty { font-size: 11px; padding: 2px 7px; border-radius: 999px; background: var(--accent); color: #fff; }
  .clean { font-size: 11px; padding: 2px 7px; border-radius: 999px; background: var(--ok); color: #fff; }

  .macro-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
  .macro-key { appearance: none; border: 1.5px solid var(--line); background: var(--key-bg); color: var(--ink); border-radius: 14px; padding: 14px 12px; text-align: left; cursor: pointer; box-shadow: var(--key-shadow); transition: transform .08s ease, box-shadow .08s ease; display: flex; flex-direction: column; gap: 6px; font-family: inherit; }
  .macro-key:active, .macro-key.pressing { transform: translateY(3px); box-shadow: var(--key-pressed); }
  .macro-top { display: flex; justify-content: space-between; align-items: center; }
  .macro-icon { width: 28px; height: 28px; border-radius: 8px; display: grid; place-items: center; font-size: 15px; font-weight: 800; color: #fff; background: var(--accent); }
  .macro-icon.green { background: var(--ok); }
  .macro-icon.blue { background: var(--blue); }
  .macro-icon.amber { background: var(--warn); }
  .macro-icon.red { background: var(--bad); }
  .macro-icon.neutral { background: var(--muted); }
  .macro-lbl { font-weight: 800; font-size: 14px; }
  .macro-sub { font-size: 11px; color: var(--muted); }

  .console { background: var(--recess); border: 1px solid var(--line); border-radius: 10px; padding: 9px 11px; font-size: 11px; max-height: 92px; overflow: auto; white-space: pre-wrap; color: var(--ink); }

  .pomo { display: flex; align-items: center; justify-content: space-between; gap: 12px; background: var(--recess); border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; }
  .pomo-time { font-size: 32px; font-weight: 800; letter-spacing: .05em; }
  .pomo-btns { display: flex; gap: 6px; }
</style>
</head>
<body>
  <div class="shell" id="shell">
    <header class="topbar">
      <div class="brand">
        <span class="led" id="connLed"></span>
        <div>
          <div class="brand-title mono" id="deskTitle">SLABDESK</div>
          <div class="brand-sub mono" id="hostMeta">connecting…</div>
        </div>
      </div>
      <div class="controls">
        <select class="pill" id="themeSel" aria-label="Theme">
          <option value="dieter">Braun / TE</option>
          <option value="oled">OLED Black</option>
          <option value="eink">E-Ink Paper</option>
          <option value="amber">Amber CRT</option>
          <option value="cockpit">Cockpit HUD</option>
          <option value="swiss">Swiss Studio</option>
        </select>
        <button class="pill" id="soundBtn" type="button">Sound: ON</button>
        <button class="pill" id="wakeBtn" type="button">WakeLock</button>
        <button class="pill" id="fsBtn" type="button">Fullscreen</button>
        <span class="clock mono" id="clock">--:--</span>
      </div>
    </header>

    <div class="alert-banner" id="alertBanner">
      <div id="alertText">Agent notification</div>
      <button class="pill" id="dismissAlert" type="button">Dismiss</button>
    </div>

    <main class="grid">
      <section class="card span-7">
        <div class="card-hd"><span>System Telemetry</span><span class="mono" id="uptimeMeta">up --</span></div>
        <div class="meters">
          <div class="meter">
            <div class="card-hd"><span>CPU</span><span class="mono" id="loadMeta">0.00</span></div>
            <div class="big-val mono" id="cpuVal">--%</div>
            <div class="bar-track"><div class="bar-fill" id="cpuBar" style="width:0%"></div></div>
          </div>
          <div class="meter">
            <div class="card-hd"><span>RAM</span><span class="mono" id="ramGb">-- GB</span></div>
            <div class="big-val mono" id="memVal">--%</div>
            <div class="bar-track"><div class="bar-fill ok" id="memBar" style="width:0%"></div></div>
          </div>
          <div class="meter">
            <div class="card-hd"><span>DISK</span><span class="mono" id="diskGb">-- GB</span></div>
            <div class="big-val mono" id="diskVal">--%</div>
            <div class="bar-track"><div class="bar-fill blue" id="diskBar" style="width:0%"></div></div>
          </div>
        </div>
        <div class="cores" id="coresBox" aria-label="CPU per-core utilization"></div>
        <svg class="spark" id="sparkSvg" viewBox="0 0 360 48" preserveAspectRatio="none"></svg>
      </section>

      <section class="card span-5">
        <div class="card-hd"><span>AI Coding Agent HUD</span><span class="mono" id="agentCost">$0.00 today</span></div>
        <div class="agent-list" id="agentList"></div>
        <div class="pomo">
          <div>
            <div class="card-hd"><span>Focus Timer</span></div>
            <div class="pomo-time mono" id="pomoTime">25:00</div>
          </div>
          <div class="pomo-btns">
            <button class="pill active" id="pomoStart" type="button">Start</button>
            <button class="pill" id="pomoReset" type="button">Reset</button>
          </div>
        </div>
      </section>

      <section class="card span-6">
        <div class="card-hd"><span>Tactile Macro Deck</span><span class="mono" id="macroMeta">Local PIN Verified</span></div>
        <div class="macro-grid" id="macroGrid"></div>
        <pre class="console mono" id="macroConsole">Tap any hardware pad to run its allowlisted command.</pre>
      </section>

      <section class="card span-6">
        <div class="card-hd"><span>Local Dev Radar</span><span class="mono" id="portCount">0 active</span></div>
        <div class="ports" id="portList"></div>
        <div class="card-hd" style="margin-top:4px;"><span>Watched Git Repos</span></div>
        <div id="repoList" style="display:flex;flex-direction:column;gap:8px;"></div>
        <div id="customWidgets" style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;"></div>
      </section>
    </main>
  </div>

<script>
(function() {
  var TOKEN = ${safeToken};
  var state = ${safeInitial};
  var soundOn = true;
  var lastAlertId = '';
  var audioCtx = null;
  var wakeLock = null;
  var pomoSec = 1500;
  var pomoTimer = null;

  function beep(freq, dur, gainVal) {
    if (!soundOn) return;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      var osc = audioCtx.createOscillator();
      var g = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(gainVal || 0.06, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
      osc.connect(g); g.connect(audioCtx.destination);
      osc.start(); osc.stop(audioCtx.currentTime + dur);
    } catch (e) {}
  }

  function clickSound() { beep(640, 0.035, 0.05); }
  function chimeSound() { beep(587, 0.14, 0.07); setTimeout(function(){ beep(880, 0.22, 0.07); }, 130); }

  function fmtUptime(sec) {
    var d = Math.floor(sec / 86400);
    var h = Math.floor((sec % 86400) / 3600);
    var m = Math.floor((sec % 3600) / 60);
    return d > 0 ? d + 'd ' + h + 'h' : h + 'h ' + m + 'm';
  }

  function fmtTok(n) {
    if (n >= 1000000) return (n / 1000000).toFixed(2) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
    return String(n);
  }

  function el(id) { return document.getElementById(id); }

  function render(snap) {
    state = snap;
    var t = snap.telemetry;
    el('deskTitle').textContent = 'SLABDESK // ' + snap.deskName.toUpperCase() + (snap.demo ? ' [DEMO]' : '');
    el('hostMeta').textContent = t.hostname + ' · ' + t.lanIp + ' · ' + t.platform + '/' + t.arch;
    el('uptimeMeta').textContent = 'up ' + fmtUptime(t.uptimeSec);
    el('cpuVal').textContent = t.cpuPercent + '%';
    el('cpuBar').style.width = t.cpuPercent + '%';
    el('loadMeta').textContent = 'load ' + t.loadAvg[0];
    el('memVal').textContent = t.memPercent + '%';
    el('memBar').style.width = t.memPercent + '%';
    el('ramGb').textContent = (t.memUsedBytes / 1073741824).toFixed(1) + '/' + (t.memTotalBytes / 1073741824).toFixed(0) + 'G';
    el('diskVal').textContent = t.diskPercent + '%';
    el('diskBar').style.width = t.diskPercent + '%';
    el('diskGb').textContent = (t.diskUsedBytes / 1073741824).toFixed(0) + '/' + (t.diskTotalBytes / 1073741824).toFixed(0) + 'G';

    var coresBox = el('coresBox');
    coresBox.innerHTML = (t.cpuCores || []).map(function(v) {
      return '<div class="core-bar" style="height:' + Math.max(8, v) + '%" title="' + v + '%"></div>';
    }).join('');

    var hist = t.cpuHistory || [];
    if (hist.length > 1) {
      var pts = hist.map(function(v, i) {
        var x = (i / (hist.length - 1)) * 360;
        var y = 44 - (v / 100) * 38;
        return x.toFixed(1) + ',' + y.toFixed(1);
      }).join(' ');
      el('sparkSvg').innerHTML =
        '<polyline fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linejoin="round" points="' + pts + '"/>';
    }

    var totalUsd = 0;
    var agentHtml = (snap.agents || []).map(function(a) {
      totalUsd += a.estimatedUsdToday || 0;
      return '<div class="agent-row">' +
        '<div class="agent-left"><span class="dot ' + a.status + '"></span><div>' +
        '<div class="agent-name">' + a.label + '</div>' +
        '<div class="agent-sub mono">' + (a.model || a.project || 'local config detected') + '</div>' +
        '</div></div>' +
        '<div class="agent-right mono">' +
        '<div class="agent-tok">' + fmtTok(a.tokensToday) + ' tok</div>' +
        '<div class="agent-status">' + a.status + ' · $' + a.estimatedUsdToday.toFixed(2) + '</div>' +
        '</div></div>';
    }).join('');
    el('agentList').innerHTML = agentHtml || '<div class="sub-meta">No local Claude Code / Codex / Cursor logs found yet.</div>';
    el('agentCost').textContent = '$' + totalUsd.toFixed(2) + ' today';

    if (snap.alerts && snap.alerts.length > 0) {
      var newest = snap.alerts[0];
      if (newest.id !== lastAlertId) {
        lastAlertId = newest.id;
        el('alertText').textContent = '[' + newest.agent + '] ' + newest.title + ' — ' + newest.message;
        el('alertBanner').classList.add('show');
        chimeSound();
      }
    }

    var openCount = 0;
    el('portList').innerHTML = (snap.radar.ports || []).map(function(p) {
      if (p.open) openCount++;
      return '<div class="port-chip mono ' + (p.open ? 'open' : '') + '"><span class="pdot"></span>:' + p.port + ' ' + p.label + '</div>';
    }).join('');
    el('portCount').textContent = openCount + ' listening';

    el('repoList').innerHTML = (snap.radar.repos || []).map(function(r) {
      var badge = r.dirtyCount > 0 ? '<span class="dirty">' + r.dirtyCount + ' dirty</span>' : '<span class="clean">clean</span>';
      return '<div class="repo-item"><div class="repo-top mono"><span>' + r.name + ' · ' + r.branch + '</span>' + badge + '</div><div class="sub-meta">' + r.lastCommit + '</div></div>';
    }).join('') || '<div class="sub-meta">No git repos configured.</div>';

    el('customWidgets').innerHTML = (snap.customWidgets || []).map(function(w) {
      return '<div class="repo-item"><div class="card-hd"><span>' + w.title + '</span></div><div class="mono" style="font-size:18px;font-weight:800;margin-top:4px;">' + w.value + '</div><div class="sub-meta">' + (w.detail || '') + '</div></div>';
    }).join('');

    var grid = el('macroGrid');
    if (grid.childElementCount !== (snap.macros || []).length) {
      grid.innerHTML = (snap.macros || []).map(function(m) {
        return '<button class="macro-key" type="button" data-id="' + m.id + '">' +
          '<div class="macro-top"><span class="macro-icon ' + (m.color || 'accent') + '">' + (m.icon || '▶') + '</span><span class="mono sub-meta">RUN</span></div>' +
          '<div class="macro-lbl">' + m.label + '</div>' +
          '<div class="macro-sub">' + (m.sublabel || '') + '</div>' +
          '</button>';
      }).join('');
      grid.querySelectorAll('.macro-key').forEach(function(btn) {
        btn.addEventListener('click', function() { triggerMacro(btn.getAttribute('data-id'), btn); });
      });
    }
  }

  function triggerMacro(id, btn) {
    clickSound();
    if (btn) btn.classList.add('pressing');
    setTimeout(function() { if (btn) btn.classList.remove('pressing'); }, 140);
    el('macroConsole').textContent = 'Running ' + id + '…';
    fetch('/api/macro/' + encodeURIComponent(id) + '?t=' + encodeURIComponent(TOKEN), { method: 'POST' })
      .then(function(r) { return r.json(); })
      .then(function(res) {
        var out = (res.stdout || res.stderr || '(no output)');
        el('macroConsole').textContent = '[' + (res.ok ? 'OK' : 'EXIT ' + res.exitCode) + ' · ' + res.durationMs + 'ms]\n' + out;
      })
      .catch(function(err) {
        el('macroConsole').textContent = 'Error: ' + err.message;
      });
  }

  // Theme selector
  var themeSel = el('themeSel');
  themeSel.value = document.documentElement.getAttribute('data-theme') || 'dieter';
  themeSel.addEventListener('change', function() {
    clickSound();
    document.documentElement.setAttribute('data-theme', themeSel.value);
    try { localStorage.setItem('slabdesk_theme', themeSel.value); } catch (e) {}
  });
  try {
    var saved = localStorage.getItem('slabdesk_theme');
    if (saved) { document.documentElement.setAttribute('data-theme', saved); themeSel.value = saved; }
  } catch (e) {}

  el('soundBtn').addEventListener('click', function() {
    soundOn = !soundOn;
    el('soundBtn').textContent = 'Sound: ' + (soundOn ? 'ON' : 'OFF');
    if (soundOn) clickSound();
  });

  el('wakeBtn').addEventListener('click', function() {
    clickSound();
    if (navigator.wakeLock && navigator.wakeLock.request) {
      if (wakeLock) {
        wakeLock.release().then(function() { wakeLock = null; el('wakeBtn').classList.remove('active'); });
      } else {
        navigator.wakeLock.request('screen').then(function(l) {
          wakeLock = l;
          el('wakeBtn').classList.add('active');
        }).catch(function() {});
      }
    }
  });

  el('fsBtn').addEventListener('click', function() {
    clickSound();
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(function() {});
    } else if (document.exitFullscreen) {
      document.exitFullscreen().catch(function() {});
    }
  });

  el('dismissAlert').addEventListener('click', function() {
    clickSound();
    el('alertBanner').classList.remove('show');
  });

  // Pomodoro
  function renderPomo() {
    var m = String(Math.floor(pomoSec / 60)).padStart(2, '0');
    var s = String(pomoSec % 60).padStart(2, '0');
    el('pomoTime').textContent = m + ':' + s;
  }
  el('pomoStart').addEventListener('click', function() {
    clickSound();
    if (pomoTimer) {
      clearInterval(pomoTimer); pomoTimer = null;
      el('pomoStart').textContent = 'Start';
    } else {
      el('pomoStart').textContent = 'Pause';
      pomoTimer = setInterval(function() {
        if (pomoSec > 0) { pomoSec--; renderPomo(); }
        else { clearInterval(pomoTimer); pomoTimer = null; el('pomoStart').textContent = 'Start'; chimeSound(); }
      }, 1000);
    }
  });
  el('pomoReset').addEventListener('click', function() {
    clickSound();
    if (pomoTimer) { clearInterval(pomoTimer); pomoTimer = null; }
    pomoSec = 1500; renderPomo(); el('pomoStart').textContent = 'Start';
  });

  // Clock + subtle OLED anti-burn-in drift every 60s
  function updateClock() {
    var d = new Date();
    el('clock').textContent = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  updateClock();
  setInterval(updateClock, 5000);
  setInterval(function() {
    if (document.documentElement.getAttribute('data-theme') === 'oled') {
      var dx = Math.round((Math.random() - 0.5) * 4);
      var dy = Math.round((Math.random() - 0.5) * 4);
      el('shell').style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    } else {
      el('shell').style.transform = '';
    }
  }, 60000);

  render(state);

  // Live SSE stream
  function connect() {
    var es = new EventSource('/api/stream?t=' + encodeURIComponent(TOKEN));
    es.onopen = function() { el('connLed').classList.remove('off'); };
    es.onmessage = function(ev) {
      try { render(JSON.parse(ev.data)); } catch (e) {}
    };
    es.onerror = function() {
      el('connLed').classList.add('off');
      es.close();
      setTimeout(connect, 2500);
    };
  }
  connect();
})();
</script>
</body>
</html>`;
}
