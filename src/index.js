#!/usr/bin/env node
import { Command } from "commander";
import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import { checkDependency, normalizeTime, buildYtDlpArgs } from "./lib.js";

const program = new Command();

program
  .name("yt-clip")
  .description("YouTube動画をダウンロード。--start/--endで時間範囲を指定すればその部分だけ取得できます。")
  .argument("<url>", "YouTube動画のURL")
  .option("-s, --start <time>", "開始時刻 (例: 1:30, 00:01:30, 90)")
  .option("-e, --end <time>", "終了時刻 (例: 2:45, 00:02:45, 165)")
  .option("-o, --output <path>", "出力先ファイルパス (拡張子含む)", null)
  .option("-f, --format <format>", "yt-dlpのフォーマット指定", "bv*+ba/best")
  .option("-a, --audio-only", "音声のみ抽出 (mp3)", false)
  .option("--list-formats", "利用可能なフォーマット一覧を表示して終了", false)
  .option("--precise", "全体をダウンロードしてから正確にトリミングする (低速だが確実)", false)
  .option("--fast", "キーフレーム境界で高速にカットする (誤差が数秒生じる場合あり)", false)
  .option("-c, --concurrency <n>", "フラグメントの並列ダウンロード数 (デフォルト: 8、大きいほど速いが回線に負荷)", "8")
  .option("--cookies-from-browser <browser>", "ボット検知回避のためブラウザのCookieを使用 (chrome, edge, firefox など)")
  .parse(process.argv);

const opts = program.opts();
const [url] = program.args;

function buildOutputTemplate() {
  if (opts.output) return opts.output;
  const ext = opts.audioOnly ? "mp3" : "mp4";
  return path.join(process.cwd(), `%(title).80s.${ext}`);
}

async function main() {
  if (!url && !opts.listFormats) {
    console.error("エラー: YouTubeのURLを指定してください。");
    process.exit(1);
  }

  if (!checkDependency("yt-dlp")) {
    console.error('エラー: "yt-dlp" が見つかりません。 pip install yt-dlp などでインストールしてください。');
    process.exit(1);
  }
  if (!checkDependency("ffmpeg")) {
    console.error('エラー: "ffmpeg" が見つかりません。 winget install ffmpeg などでインストールしてください。');
    process.exit(1);
  }

  if (opts.listFormats) {
    const child = spawn("yt-dlp", ["-F", url], { stdio: "inherit" });
    child.on("exit", (code) => process.exit(code ?? 0));
    return;
  }

  let start = null;
  let end = null;
  try {
    start = normalizeTime(opts.start);
    end = normalizeTime(opts.end);
  } catch (err) {
    console.error(`エラー: ${err.message}`);
    process.exit(1);
  }

  const outputTemplate = buildOutputTemplate();
  const outDir = path.dirname(outputTemplate);
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  let args;
  try {
    args = buildYtDlpArgs({
      url,
      start,
      end,
      outputTemplate,
      format: opts.format,
      audioOnly: opts.audioOnly,
      precise: opts.precise,
      keyframeAccurate: !opts.fast,
      concurrency: parseInt(opts.concurrency, 10) || 8,
      cookiesFromBrowser: opts.cookiesFromBrowser || null,
    });
  } catch (err) {
    console.error(`エラー: ${err.message}`);
    process.exit(1);
  }

  if (opts.precise && (start || end)) {
    console.log("注意: --precise 指定のため全体をダウンロードしてから切り出します(時間がかかります)。");
  }

  console.log(`実行コマンド: yt-dlp ${args.map((a) => (a.includes(" ") ? `"${a}"` : a)).join(" ")}`);

  const child = spawn("yt-dlp", args, { stdio: "inherit" });
  child.on("exit", (code) => {
    if (code === 0) {
      console.log("ダウンロード完了。");
    } else {
      console.error(`yt-dlp が終了コード ${code} で失敗しました。`);
    }
    process.exit(code ?? 1);
  });
  child.on("error", (err) => {
    console.error("実行エラー:", err.message);
    process.exit(1);
  });
}

main();
