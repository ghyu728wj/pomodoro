const { app, BrowserWindow, ipcMain, Notification, Tray, Menu, nativeImage, screen } = require('electron');
const path = require('path');

let mainWindow;
let alertWindow;
let tray;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 400,
    height: 640,
    resizable: false,
    maximizable: false,
    minimizable: true,
    alwaysOnTop: false,
    fullscreenable: false,
    titleBarStyle: 'hiddenInset',
    vibrancy: 'under-window',
    visualEffectState: 'active',
    transparent: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    icon: path.join(__dirname, 'assets', 'icon.png'),
  });

  mainWindow.loadFile('index.html');

  mainWindow.on('close', (event) => {
    if (!app.isQuiting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function createAlertWindow(title, body) {
  // Close existing alert window
  if (alertWindow && !alertWindow.isDestroyed()) {
    alertWindow.close();
  }

  const primaryDisplay = screen.getPrimaryDisplay();
  const { width, height } = primaryDisplay.workAreaSize;

  alertWindow = new BrowserWindow({
    width: 380,
    height: 220,
    x: Math.round((width - 380) / 2),
    y: Math.round((height - 220) / 2),
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    transparent: true,
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  const htmlContent = `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Hiragino Sans GB', sans-serif;
  background: linear-gradient(160deg, #1a2f3a 0%, #2d4a3e 100%);
  color: #f5f0e6;
  height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px;
  border-radius: 20px;
  overflow: hidden;
  position: relative;
}
.leaf {
  position: absolute;
  top: 12px;
  right: 16px;
  font-size: 20px;
  opacity: 0.3;
}
.title {
  font-size: 22px;
  font-weight: 600;
  margin-bottom: 12px;
  color: #e8d5b5;
  text-shadow: 0 2px 8px rgba(0,0,0,0.3);
}
.body {
  font-size: 15px;
  line-height: 1.6;
  text-align: center;
  color: #b8c9b8;
  margin-bottom: 20px;
}
.close-btn {
  background: linear-gradient(135deg, rgba(232, 213, 181, 0.9), rgba(210, 180, 140, 0.9));
  color: #2d2618;
  border: none;
  padding: 10px 32px;
  border-radius: 14px;
  font-size: 15px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.3s;
  letter-spacing: 1px;
}
.close-btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 16px rgba(232, 213, 181, 0.3);
}
</style>
</head>
<body>
  <div class="leaf">&#127807;</div>
  <div class="title">${title.replace(/"/g, '&quot;')}</div>
  <div class="body">${body.replace(/"/g, '&quot;')}</div>
  <button class="close-btn" onclick="window.close()">知道了</button>
  <script>
    // Auto close after 15 seconds
    setTimeout(() => window.close(), 15000);
  </script>
</body>
</html>
  `;

  alertWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(htmlContent));

  alertWindow.once('ready-to-show', () => {
    alertWindow.show();
    // Bounce the dock icon on macOS
    if (app.dock) {
      app.dock.bounce('informational');
    }
  });

  alertWindow.on('closed', () => {
    alertWindow = null;
  });
}

function createTray() {
  const iconPath = path.join(__dirname, 'assets', 'tray-icon.png');
  const trayIcon = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
  tray = new Tray(trayIcon);

  const contextMenu = Menu.buildFromTemplate([
    {
      label: '显示',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
        } else {
          createWindow();
        }
      }
    },
    {
      label: '退出',
      click: () => {
        app.isQuiting = true;
        app.quit();
      }
    }
  ]);

  tray.setToolTip('森之番茄钟');
  tray.setContextMenu(contextMenu);

  tray.on('click', () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) {
        mainWindow.hide();
      } else {
        mainWindow.show();
      }
    }
  });
}

app.whenReady().then(() => {
  createWindow();
  createTray();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else if (mainWindow) {
      mainWindow.show();
    }
  });
});

app.on('window-all-closed', () => {
  // Do nothing, keep app running in tray on macOS
});

ipcMain.handle('show-notification', async (event, { title, body }) => {
  if (Notification.isSupported()) {
    new Notification({
      title,
      body,
      silent: false,
    }).show();
  }
});

ipcMain.handle('update-tray-tooltip', async (event, text) => {
  if (tray) {
    tray.setToolTip(text);
  }
});

ipcMain.handle('set-always-on-top', async (event, flag) => {
  if (mainWindow) {
    mainWindow.setAlwaysOnTop(flag, 'floating');
  }
});

ipcMain.handle('show-alert', async (event, title, body) => {
  createAlertWindow(title, body);
});
