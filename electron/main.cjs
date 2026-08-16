const { app, BrowserWindow, Tray, Menu, screen, nativeImage } = require("electron");
const path = require("path");
const fs = require("fs");

const APP_URL = process.env.FOCUSLY_URL || "https://focusly-achieve.lovable.app";
const configPath = () => path.join(app.getPath("userData"), "widget.json");

function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(configPath(), "utf8"));
  } catch {
    return {};
  }
}
function writeConfig(next) {
  try {
    fs.writeFileSync(configPath(), JSON.stringify({ ...readConfig(), ...next }, null, 2));
  } catch {
    /* ignore */
  }
}

let mainWindow = null;
let widgetWindow = null;
let tray = null;

function createMainWindow() {
  if (mainWindow) return mainWindow.show();
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    title: "Focusly Achieve",
    backgroundColor: "#0b0b12",
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });
  mainWindow.loadURL(APP_URL);
  mainWindow.on("closed", () => (mainWindow = null));
  return mainWindow;
}

function createWidgetWindow() {
  if (widgetWindow) {
    widgetWindow.show();
    widgetWindow.focus();
    return widgetWindow;
  }
  const { workArea } = screen.getPrimaryDisplay();
  const saved = readConfig().bounds;
  const width = 320;
  const height = 460;

  widgetWindow = new BrowserWindow({
    width: saved?.width ?? width,
    height: saved?.height ?? height,
    x: saved?.x ?? workArea.x + workArea.width - width - 24,
    y: saved?.y ?? workArea.y + 24,
    frame: false,
    transparent: true,
    resizable: true,
    skipTaskbar: true,
    alwaysOnTop: true,
    minWidth: 240,
    minHeight: 200,
    backgroundColor: "#00000000",
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });

  widgetWindow.setAlwaysOnTop(true, "screen-saver");
  widgetWindow.setOpacity(readConfig().opacity ?? 1);

  if (process.platform === "darwin") {
    widgetWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }

  widgetWindow.loadURL(`${APP_URL}/widget?compact=1`);

  const persistBounds = () => writeConfig({ bounds: widgetWindow.getBounds() });
  widgetWindow.on("moved", persistBounds);
  widgetWindow.on("resized", persistBounds);
  widgetWindow.on("closed", () => (widgetWindow = null));
  return widgetWindow;
}

function buildTray() {
  const icon = nativeImage.createEmpty();
  tray = new Tray(icon);
  tray.setToolTip("Focusly Achieve");
  const opacities = [1, 0.9, 0.75, 0.6];
  const refresh = () =>
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: "Open full app", click: () => createMainWindow() },
        {
          label: widgetWindow ? "Hide desktop widget" : "Show desktop widget",
          click: () => {
            if (widgetWindow) widgetWindow.close();
            else createWidgetWindow();
            refresh();
          },
        },
        {
          label: "Always on top",
          type: "checkbox",
          checked: true,
          click: (item) => widgetWindow?.setAlwaysOnTop(item.checked, "screen-saver"),
        },
        {
          label: "Transparency",
          submenu: opacities.map((o) => ({
            label: `${Math.round(o * 100)}%`,
            type: "radio",
            checked: (readConfig().opacity ?? 1) === o,
            click: () => {
              widgetWindow?.setOpacity(o);
              writeConfig({ opacity: o });
            },
          })),
        },
        {
          label: "Reset widget position",
          click: () => {
            writeConfig({ bounds: null });
            widgetWindow?.close();
            createWidgetWindow();
          },
        },
        { type: "separator" },
        { label: "Quit", click: () => app.quit() },
      ]),
    );
  refresh();
}

app.whenReady().then(() => {
  // Widget-first: the floating widget is the point of the desktop app.
  createWidgetWindow();
  buildTray();

  app.on("activate", () => {
    if (!widgetWindow) createWidgetWindow();
  });
});

app.on("window-all-closed", () => {
  // keep the tray alive so the widget can be brought back
  if (!widgetWindow && !tray) app.quit();
});

