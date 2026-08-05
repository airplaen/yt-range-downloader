import { spawnSync } from "node:child_process";

/**
 * ツールの存在確認
 */
export function checkDependency(bin) {
  const versionFlag = bin === "ffmpeg" ? "-version" : "--version";
  const result = spawnSync(bin, [versionFlag], { stdio: "ignore" });
  return !(result.error || result.status !== 0);
}

/**
 * "1:30" "01:30" "00:01:30" "90" などを yt-dlp が受け付ける HH:MM:SS 形式に正規化する
 */
export function normalizeTime(input) {
  if (input == null || input === "") return null;
  const str = String(input).trim();

  if (/^\d+(\.\d+)?$/.test(str)) {
    return secondsToHms(parseFloat(str));
  }

  const parts = str.split(":").map((p) => p.trim());
  if (parts.some((p) => !/^\d+(\.\d+)?$/.test(p))) {
    throw new Error(`時刻の形式が不正です: "${input}" (例: 90, 1:30, 00:01:30)`);
  }

  let h = 0, m = 0, s = 0;
  if (parts.length === 2) {
    [m, s] = parts.map(Number);
  } else if (parts.length === 3) {
    [h, m, s] = parts.map(Number);
  } else {
    throw new Error(`時刻の形式が不正です: "${input}"`);
  }
  return secondsToHms(h * 3600 + m * 60 + s);
}

export function secondsToHms(totalSeconds) {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return [h, m, s]
    .map((v, i) => (i === 0 ? String(v) : String(v).padStart(2, "0")))
    .join(":");
}

/**
 * 開始/終了時刻(正規化済み文字列)からyt-dlpの引数配列を組み立てる
 */
export function buildYtDlpArgs({ url, start, end, outputTemplate, format, audioOnly, precise, keyframeAccurate = true, concurrency = 8, cookiesFromBrowser }) {
  if (start && end) {
    const toSec = (hms) => {
      const [h, m, s] = hms.split(":").map(Number);
      return h * 3600 + m * 60 + s;
    };
    if (toSec(start) >= toSec(end)) {
      throw new Error("開始時刻は終了時刻より前である必要があります。");
    }
  }

  const args = [url];

  // YouTubeのボット検知を回避するため、ブラウザのログイン済みCookieを利用する
  if (cookiesFromBrowser) {
    args.push("--cookies-from-browser", cookiesFromBrowser);
  }

  if (audioOnly) {
    args.push("-x", "--audio-format", "mp3");
  } else {
    args.push("-f", format || "bv*+ba/best", "--merge-output-format", "mp4");
  }

  args.push("-o", outputTemplate);

  // フラグメントを並列取得することで大幅に高速化する(特に配信アーカイブなど分割数が多い動画で効果大)
  args.push("-N", String(concurrency));
  // ネットワーク遅延によるフラグメント取得の詰まりを緩和
  args.push("--buffer-size", "16M");
  // 一時的な取得失敗で全体が止まらないようリトライを厚めにする
  args.push("--fragment-retries", "10");

  if ((start || end) && !precise) {
    const rangeStart = start ?? "0";
    const rangeEnd = end ?? "inf";
    args.push("--download-sections", `*${rangeStart}-${rangeEnd}`);
    if (keyframeAccurate) {
      // 指定秒ぴったりにカット(前後を再エンコードするため多少遅くなる)
      args.push("--force-keyframes-at-cuts");
    }
    // keyframeAccurate=false の場合は最寄りのキーフレームでカットするため高速だが、
    // 数秒程度のズレが生じることがある
  }
  // precise モードはセクション指定を使わず全体取得のみ行う。
  // 正確なトリミングはダウンロード完了後に呼び出し側でffmpegを実行する想定。

  return args;
}
