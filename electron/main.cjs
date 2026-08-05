// Electronのメインプロセス。
// package.json の "type": "module" の影響を受けないよう .cjs にしている
// (Electron本体はCommonJSでの起動が最も安定するため)。
// ExpressサーバーはESMモジュールなので動的import()で読み込む。
const { app, BrowserWindow, Menu, shell } = require("electron");

let mainWindow;
let httpServer;

async function createWindow() {
  const { startServer } = await import("../server/server.js");
  const { port, server } = await startServer(process.env.PORT || 3000);
  httpServer = server;

  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    width: 980,
    height: 860,
    minWidth: 720,
    minHeight: 640,
    title: "YouTube 範囲ダウンローダー",
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadURL(`http://localhost:${port}`);

  // 外部リンク(例: yt-dlpのGitHub Wikiなど)は既定のブラウザで開く
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  if (httpServer) httpServer.close();
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
