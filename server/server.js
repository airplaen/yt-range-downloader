import express from "express";
import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { EventEmitter } from "node:events";
import { checkDependency, normalizeTime, buildYtDlpArgs } from "../src/lib.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOWNLOAD_DIR = path.join(__dirname, "..", "downloads");
if (!fs.existsSync(DOWNLOAD_DIR)) fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const jobs = new Map(); // jobId -> { emitter, logs: string[], done: boolean, code: number|null, outputDir }

app.get("/api/status", (req, res) => {
  res.json({
    ytDlp: checkDependency("yt-dlp"),
    ffmpeg: checkDependency("ffmpeg"),
    downloadDir: DOWNLOAD_DIR,
  });
});

app.post("/api/download", (req, res) => {
  const { url, start, end, output, format, audioOnly, precise, fastCut, concurrency, cookiesFromBrowser } = req.body || {};

  if (!url || typeof url !== "string") {
    return res.status(400).json({ error: "URLを指定してください。" });
  }
  if (!checkDependency("yt-dlp")) {
    return res.status(500).json({ error: "yt-dlp が見つかりません。インストールしてからやり直してください。" });
  }
  if (!checkDependency("ffmpeg")) {
    return res.status(500).json({ error: "ffmpeg が見つかりません。インストールしてからやり直してください。" });
  }

  let normStart, normEnd;
  try {
    normStart = normalizeTime(start);
    normEnd = normalizeTime(end);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }

  const ext = audioOnly ? "mp3" : "mp4";
  const filenameBase = output && output.trim() ? output.trim().replace(/[\\/:*?"<>|]/g, "_") : "%(title).80s";
  const outputTemplate = path.join(DOWNLOAD_DIR, `${filenameBase}.${ext}`);

  let args;
  try {
    args = buildYtDlpArgs({
      url,
      start: normStart,
      end: normEnd,
      outputTemplate,
      format,
      audioOnly: !!audioOnly,
      precise: !!precise,
      keyframeAccurate: !fastCut,
      concurrency: parseInt(concurrency, 10) || 8,
      cookiesFromBrowser: cookiesFromBrowser || null,
    });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }

  const jobId = crypto.randomUUID();
  const emitter = new EventEmitter();
  const job = { emitter, logs: [], done: false, code: null };
  jobs.set(jobId, job);

  const child = spawn("yt-dlp", args, { cwd: DOWNLOAD_DIR });

  const pushLine = (line) => {
    job.logs.push(line);
    job.emitter.emit("log", line);
  };

  pushLine(`実行コマンド: yt-dlp ${args.map((a) => (a.includes(" ") ? `"${a}"` : a)).join(" ")}`);

  child.stdout.on("data", (chunk) => {
    chunk.toString().split(/\r?\n/).filter(Boolean).forEach(pushLine);
  });
  child.stderr.on("data", (chunk) => {
    chunk.toString().split(/\r?\n/).filter(Boolean).forEach(pushLine);
  });
  child.on("exit", (code) => {
    job.done = true;
    job.code = code;
    pushLine(code === 0 ? "ダウンロード完了。" : `失敗しました (終了コード ${code})`);
    job.emitter.emit("done", code);
  });
  child.on("error", (err) => {
    job.done = true;
    job.code = -1;
    pushLine(`実行エラー: ${err.message}`);
    job.emitter.emit("done", -1);
  });

  res.json({ jobId, downloadDir: DOWNLOAD_DIR });
});

app.get("/api/progress/:jobId", (req, res) => {
  const job = jobs.get(req.params.jobId);
  if (!job) return res.status(404).end();

  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.flushHeaders?.();

  // 既存ログを送信
  for (const line of job.logs) {
    res.write(`data: ${JSON.stringify({ line })}\n\n`);
  }
  if (job.done) {
    res.write(`data: ${JSON.stringify({ done: true, code: job.code })}\n\n`);
    return res.end();
  }

  const onLog = (line) => res.write(`data: ${JSON.stringify({ line })}\n\n`);
  const onDone = (code) => {
    res.write(`data: ${JSON.stringify({ done: true, code })}\n\n`);
    res.end();
  };
  job.emitter.on("log", onLog);
  job.emitter.on("done", onDone);

  req.on("close", () => {
    job.emitter.off("log", onLog);
    job.emitter.off("done", onDone);
  });
});

export { app, DOWNLOAD_DIR };

/**
 * サーバーを起動する。Electron・CLIどちらからも呼び出せる。
 */
export function startServer(port = process.env.PORT || 3000) {
  return new Promise((resolve, reject) => {
    const server = app.listen(port, () => {
      resolve({ port, server, downloadDir: DOWNLOAD_DIR });
    });
    server.on("error", reject);
  });
}

// `node server/server.js` で直接実行された場合のみ、自動起動してブラウザを開く。
// Electronからモジュールとしてimportされた場合はこのブロックは実行されない。
const isMain = process.argv[1] && import.meta.url === `file://${process.argv[1].replace(/\\/g, "/")}`;
if (isMain) {
  startServer().then(async ({ port }) => {
    const url = `http://localhost:${port}`;
    console.log(`GUIサーバーを起動しました: ${url}`);
    console.log(`ダウンロード先フォルダ: ${DOWNLOAD_DIR}`);
    try {
      const { default: open } = await import("open");
      await open(url);
    } catch {
      console.log("ブラウザが自動で開かない場合は上記URLを手動で開いてください。");
    }
  });
}
