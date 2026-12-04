// Trading Desk · PAPER
// Scriptable home-screen widget. Paste this file into the Scriptable app
// and name the script "Trading Desk". Paper trading only — pretend money.
//
// Feed: textdb.dev (same payload the dashboard polls). Tap opens the live page.

const FEED_URL = "https://textdb.dev/api/data/royale-f5cc1635639fb8010e605e44";
const DASHBOARD_URL = "https://iwandavies24-rgb.github.io/trading-desk/";
const DEFAULT_START = 300;
const REFRESH_MINUTES = 5;
const TZ = "Europe/London";

const COL = {
  bg: "#000000",
  text: "#FFFFFF",
  sub: "#8E8E93",
  green: "#32D74B",
  red: "#FF453A",
  warn: "#FF9F0A",
  line: "#38383A",
};

function finiteNumber(value, fallback) {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function formatUsd(value) {
  const n = finiteNumber(value, 0);
  const abs = Math.abs(n);
  const body = abs.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (n < 0 ? "-$" : "$") + body;
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function formatCountdown(ms) {
  const total = Math.max(0, Math.floor(finiteNumber(ms, 0) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return h + ":" + pad2(m) + ":" + pad2(s);
  return pad2(m) + ":" + pad2(s);
}

function formatLondonTime(ms) {
  const t = finiteNumber(ms, NaN);
  if (!Number.isFinite(t)) return "—";
  try {
    return new Date(t).toLocaleTimeString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: TZ,
    });
  } catch (err) {
    const d = new Date(t);
    return pad2(d.getUTCHours()) + ":" + pad2(d.getUTCMinutes());
  }
}

function equityHistory(data) {
  const hist = data && data.history && typeof data.history === "object" ? data.history : {};
  const ts = Array.isArray(hist.ts) ? hist.ts : [];
  const series = hist.series && typeof hist.series === "object" ? hist.series : {};
  const keys = Object.keys(series).filter((k) => Array.isArray(series[k]));
  if (!ts.length || !keys.length) return [];
  const out = [];
  const n = ts.length;
  for (let i = 0; i < n; i++) {
    let sum = 0;
    let seen = false;
    for (let k = 0; k < keys.length; k++) {
      const v = series[keys[k]][i];
      if (v == null || v === "") continue;
      const num = finiteNumber(v, NaN);
      if (!Number.isFinite(num)) continue;
      sum += num;
      seen = true;
    }
    if (seen) out.push(sum);
  }
  return out;
}

function pickLeader(bots) {
  const alive = bots.filter((b) => b && (b.alive === undefined ? true : !!b.alive));
  alive.sort((a, b) => {
    const ra = finiteNumber(a.rank, 9999);
    const rb = finiteNumber(b.rank, 9999);
    if (ra !== rb) return ra - rb;
    return finiteNumber(b.equity, 0) - finiteNumber(a.equity, 0);
  });
  const name = alive[0] && alive[0].name != null ? String(alive[0].name).trim() : "";
  return name || "—";
}

function resolvePhase(data, nowMs) {
  const raw = String((data && data.phase) || "").toLowerCase();
  if (raw === "waiting") return "waiting";
  if (raw === "trading" || raw === "live") return "live";
  if (raw === "finished") return "finished";
  const startTs = Date.parse((data && data.start) || "");
  const endTs = Date.parse((data && data.end) || "");
  if (Number.isFinite(endTs) && nowMs >= endTs) return "finished";
  if (Number.isFinite(startTs) && nowMs < startTs) return "waiting";
  if (Number.isFinite(startTs)) return "live";
  return "unknown";
}

function phaseText(data, phase, nowMs) {
  if (phase === "waiting") {
    const target = (data.next && data.next.ts) || data.start;
    const ms = Date.parse(target || "");
    if (Number.isFinite(ms)) return "Waiting · starts in " + formatCountdown(ms - nowMs);
    return "Waiting · starts 09:00 London";
  }
  if (phase === "live") return "Live";
  if (phase === "finished") return "Finished";
  return data && data.phase ? String(data.phase) : "—";
}

// Pure parse/format path — safe to call from Node with no Scriptable APIs.
function computeView(data, nowMs) {
  const src = data && typeof data === "object" && !Array.isArray(data) ? data : {};
  const now = Number.isFinite(nowMs) ? nowMs : Date.now();
  const startCapital = finiteNumber(src.start_capital, DEFAULT_START);
  const bots = Array.isArray(src.bots) ? src.bots : [];

  let equity = finiteNumber(src.total_equity, NaN);
  if (!Number.isFinite(equity)) {
    if (bots.length) {
      equity = bots.reduce((sum, b) => {
        if (!b || b.alive === false) return sum;
        return sum + finiteNumber(b.equity, 0);
      }, 0);
    } else {
      equity = startCapital;
    }
  }

  const changeAbs = equity - startCapital;
  const changePct = startCapital !== 0 ? (changeAbs / startCapital) * 100 : 0;
  const positive = changeAbs >= 0;
  const changeText = (positive ? "+" : "-") + Math.abs(changePct).toFixed(2) + "%";

  const aliveFromFlag = bots.filter((b) => b && (b.alive === undefined ? true : !!b.alive)).length;
  const alive = finiteNumber(src.n_alive, aliveFromFlag);
  const leader = pickLeader(bots);
  const phase = resolvePhase(src, now);
  const phaseLine = phaseText(src, phase, now);
  const spark = equityHistory(src);
  const equityText = formatUsd(equity);
  const startText = formatUsd(startCapital);
  const vsText = equityText + " vs " + startText;

  return {
    title: "Trading Desk · PAPER",
    equity,
    startCapital,
    equityText,
    startText,
    vsText,
    changeAbs,
    changePct,
    changeText,
    positive,
    leader,
    leaderText: leader === "—" ? "Leader —" : leader + " leads",
    alive,
    aliveText: String(alive) + " alive",
    phase,
    phaseText: phaseLine,
    spark,
    lines: [
      "Trading Desk · PAPER",
      vsText + "  " + changeText,
      "Leader " + leader,
      String(alive) + " alive",
      phaseLine,
      spark.length >= 2 ? "sparkline " + spark.length + " pts" : "no sparkline",
    ],
  };
}

// --- Scriptable widget (skipped in Node) ---

function color(hex) {
  return new Color(hex);
}

function cachePath() {
  const fm = FileManager.local();
  return fm.joinPath(fm.documentsDirectory(), "trading-desk-widget-cache.json");
}

function readCache() {
  try {
    const fm = FileManager.local();
    const path = cachePath();
    if (!fm.fileExists(path)) return null;
    const parsed = JSON.parse(fm.readString(path));
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch (err) {
    return null;
  }
}

function writeCache(payload) {
  try {
    FileManager.local().writeString(cachePath(), JSON.stringify(payload));
  } catch (err) {
    // ignore cache write errors
  }
}

async function loadFeed() {
  const req = new Request(FEED_URL + "?_=" + Date.now());
  req.timeoutInterval = 15;
  req.headers = { Accept: "application/json, text/plain, */*" };
  const text = await req.loadString();
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== "object" || parsed.error) {
    throw new Error((parsed && parsed.error) || "bad feed");
  }
  return parsed;
}

function drawSparkline(values, hex, width, height) {
  if (!values || values.length < 2) return null;
  const dc = new DrawContext();
  dc.size = new Size(width, height);
  dc.opaque = false;
  dc.respectScreenScale = true;

  let lo = values[0];
  let hi = values[0];
  for (let i = 1; i < values.length; i++) {
    if (values[i] < lo) lo = values[i];
    if (values[i] > hi) hi = values[i];
  }
  const span = hi - lo || 1;
  const padX = 2;
  const padY = 3;
  const path = new Path();
  for (let i = 0; i < values.length; i++) {
    const x = padX + (i / (values.length - 1)) * (width - padX * 2);
    const y = padY + (1 - (values[i] - lo) / span) * (height - padY * 2);
    if (i === 0) path.move(new Point(x, y));
    else path.addLine(new Point(x, y));
  }
  dc.setStrokeColor(color(hex));
  dc.setLineWidth(2);
  dc.addPath(path);
  dc.strokePath();
  return dc.getImage();
}

function addLabel(parent, text, opts) {
  const t = parent.addText(text);
  t.textColor = color(opts.color || COL.text);
  t.font = opts.bold
    ? Font.boldSystemFont(opts.size)
    : opts.semibold
      ? Font.semiboldSystemFont(opts.size)
      : Font.systemFont(opts.size);
  t.lineLimit = opts.lines == null ? 1 : opts.lines;
  if (opts.scale) t.minimumScaleFactor = opts.scale;
  if (opts.right) t.rightAlignText();
  return t;
}

function buildWidget(view, family, status) {
  const small = family === "small";
  const w = new ListWidget();
  w.backgroundColor = color(COL.bg);
  w.url = DASHBOARD_URL;
  w.refreshAfterDate = new Date(Date.now() + REFRESH_MINUTES * 60 * 1000);
  w.setPadding(small ? 10 : 12, small ? 12 : 14, small ? 10 : 12, small ? 12 : 14);

  const accent = view.positive ? COL.green : COL.red;
  const offline = !!(status && status.offline);

  addLabel(w, view.title, { size: small ? 11 : 12, semibold: true, scale: 0.7 });
  w.addSpacer(small ? 4 : 6);

  if (small) {
    addLabel(w, view.equityText, { size: 22, bold: true, scale: 0.55 });
    addLabel(w, "vs " + view.startText + "  " + view.changeText, {
      size: 11,
      color: accent,
      semibold: true,
      scale: 0.7,
    });
    w.addSpacer(4);
    addLabel(w, view.phaseText, { size: 11, color: COL.sub, scale: 0.7 });
    addLabel(w, view.leader + " · " + view.aliveText, { size: 11, color: COL.sub, scale: 0.7 });
  } else {
    const top = w.addStack();
    top.layoutHorizontally();
    top.centerAlignContent();
    const left = top.addStack();
    left.layoutVertically();
    addLabel(left, view.equityText, { size: 28, bold: true, scale: 0.55 });
    addLabel(left, "vs " + view.startText + "  " + view.changeText, {
      size: 13,
      color: accent,
      semibold: true,
      scale: 0.7,
    });
    top.addSpacer();
    const right = top.addStack();
    right.layoutVertically();
    addLabel(right, view.phaseText, { size: 12, color: COL.sub, scale: 0.7, right: true });
    addLabel(right, view.leaderText, { size: 12, semibold: true, scale: 0.7, right: true });
    addLabel(right, view.aliveText, { size: 12, color: COL.sub, scale: 0.7, right: true });
  }

  const sparkW = small ? 130 : 300;
  const sparkH = small ? 28 : 36;
  const img = drawSparkline(view.spark, accent, sparkW, sparkH);
  if (img) {
    w.addSpacer(small ? 4 : 8);
    const image = w.addImage(img);
    image.imageSize = new Size(sparkW, sparkH);
    image.resizable = true;
    image.centerAlignImage();
  }

  if (offline) {
    w.addSpacer(4);
    const when = status && status.lastUpdateMs
      ? "Offline · last update " + formatLondonTime(status.lastUpdateMs) + " London"
      : "Offline · no data yet";
    addLabel(w, when, { size: 10, color: COL.warn, scale: 0.7 });
  }

  return w;
}

async function runWidget() {
  let data = null;
  let offline = false;
  let lastUpdateMs = null;
  const cached = readCache();

  try {
    data = await loadFeed();
    lastUpdateMs = Date.now();
    writeCache({ fetchedAt: lastUpdateMs, data });
  } catch (err) {
    offline = true;
    if (cached && cached.data) {
      data = cached.data;
      lastUpdateMs = finiteNumber(cached.fetchedAt, NaN);
      if (!Number.isFinite(lastUpdateMs) && data && data.pushed_at) {
        lastUpdateMs = finiteNumber(data.pushed_at, 0) * 1000;
      }
    } else {
      data = {};
    }
  }

  const family = (typeof config !== "undefined" && config.widgetFamily) || "medium";
  const view = computeView(data, Date.now());
  const widget = buildWidget(view, family, { offline, lastUpdateMs });

  Script.setWidget(widget);
  if (typeof config === "undefined" || !config.runsInWidget) {
    if (family === "small") await widget.presentSmall();
    else await widget.presentMedium();
  }
  Script.complete();
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    FEED_URL,
    DASHBOARD_URL,
    DEFAULT_START,
    computeView,
    formatUsd,
    formatCountdown,
    equityHistory,
  };
}

if (typeof ListWidget !== "undefined") {
  runWidget().catch((err) => {
    try {
      const fallback = computeView({}, Date.now());
      const w = buildWidget(fallback, (typeof config !== "undefined" && config.widgetFamily) || "medium", {
        offline: true,
        lastUpdateMs: null,
      });
      Script.setWidget(w);
      Script.complete();
    } catch (err2) {
      Script.complete();
    }
  });
}
