# yt-range-downloader

YouTube動画を、指定した時間範囲だけダウンロードできるNode.js製CLIツールです。
内部では [yt-dlp](https://github.com/yt-dlp/yt-dlp) を呼び出しています(YouTube側の仕様変更に強く、活発にメンテナンスされているため)。

## 事前準備

以下がシステムにインストールされている必要があります。

```bash
# yt-dlp
pip install yt-dlp
# または
brew install yt-dlp

# ffmpeg (範囲指定のカットに必須)
sudo apt install ffmpeg
# または
brew install ffmpeg
```

このプロジェクトの依存関係(commander)をインストール:

```bash
npm install
```

## 使い方

### 動画全体をダウンロード

```bash
node src/index.js "https://www.youtube.com/watch?v=XXXXXXXXXXX"
```

### 時間範囲を指定してダウンロード

1分30秒〜2分45秒だけ欲しい場合:

```bash
node src/index.js "https://www.youtube.com/watch?v=XXXXXXXXXXX" -s 1:30 -e 2:45
```

時刻は以下のいずれの形式でもOKです:
- `90` (秒数)
- `1:30` (分:秒)
- `00:01:30` (時:分:秒)

開始・終了はどちらか片方だけでも指定可能です(例: `-s 1:30` だけなら1:30〜最後まで)。

### 出力ファイル名を指定

```bash
node src/index.js "URL" -s 1:30 -e 2:45 -o clip.mp4
```

### 音声のみ抽出 (mp3)

```bash
node src/index.js "URL" -s 1:30 -e 2:45 -a
```

### 利用可能なフォーマット(画質)を確認

```bash
node src/index.js "URL" --list-formats
```

確認したフォーマットIDを使って画質を指定する場合:

```bash
node src/index.js "URL" -s 1:30 -e 2:45 -f 137+140
```

### より正確なカットが必要な場合

デフォルトでも `--force-keyframes-at-cuts` によりキーフレーム境界に依存しない正確なカットを行いますが、
それでもズレが気になる場合は `--precise` を付けると、動画全体を一度ダウンロードしてから
ffmpegで正確にトリミングします(処理時間は長くなります)。

```bash
node src/index.js "URL" -s 1:30 -e 2:45 --precise
```

## GUIで使う

コマンド操作なしで、ブラウザ画面から操作できるGUIモードもあります。

```bash
npm install
npm run gui
```

実行すると `http://localhost:3000` でローカルサーバーが起動し、自動でブラウザが開きます。
(自動で開かない場合は表示されたURLを手動でブラウザに入力してください)

画面上で以下を指定できます:
- 動画URL
- 開始時刻・終了時刻(任意)
- 出力ファイル名(任意)
- 画質(プルダウン)
- 音声のみ抽出のON/OFF
- 正確なトリミングのON/OFF

「ダウンロード開始」を押すとリアルタイムで進捗ログが表示されます。
ダウンロードしたファイルは `yt-range-downloader/downloads` フォルダに保存されます。

**Windowsでの起動方法**: コマンドプロンプトまたはPowerShellで `yt-range-downloader` フォルダに移動し、`npm run gui` を実行してください。サーバーはローカルPC内だけで動作し、外部に公開されることはありません。

## デスクトップアプリとして使う(Electron)

ブラウザを使わず、アイコンから起動できるデスクトップアプリとしても使えます。

**開発モードで起動(ビルド不要ですぐ試せる):**
```bash
npm install
npm run app
```

**配布用の実行ファイル(.exe)を作る:**

Windows実機で以下を実行してください(このビルドはWindows上で行う必要があります):
```powershell
npm install
npm run dist
```
`dist` フォルダの中に、インストーラー版(`.exe`、NSIS形式)とポータブル版(`.exe`単体で持ち運べる版)の両方が生成されます。ポータブル版は他のPCにコピーしてダブルクリックするだけで起動できます。

インストーラー版を実行すればデスクトップやスタートメニューにショートカットが作成され、以降はそこから起動できます。

内部的にはこれまでと同じExpressサーバー(GUI)をElectronのウィンドウ内に表示しているだけなので、機能・操作方法はブラウザ版とまったく同じです。

## コマンド一覧

| オプション | 説明 |
|---|---|
| `-s, --start <time>` | 開始時刻 |
| `-e, --end <time>` | 終了時刻 |
| `-o, --output <path>` | 出力ファイルパス |
| `-f, --format <format>` | yt-dlpのフォーマット指定 (デフォルト: `bv*+ba/best`) |
| `-a, --audio-only` | 音声のみ抽出 (mp3) |
| `--list-formats` | フォーマット一覧を表示 |
| `--precise` | 全体DL後に正確トリミング |

## 注意事項

- 著作権者の許諾なくコンテンツをダウンロード・再配布することは、YouTubeの利用規約や著作権法に抵触する場合があります。私的利用の範囲(バックアップ、オフライン視聴など)にとどめてください。
- YouTube側の仕様変更により yt-dlp がエラーを出す場合は `pip install -U yt-dlp` で最新化してください。
