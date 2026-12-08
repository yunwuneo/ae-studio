import path from 'path'
import { domainToUnicode, pathToFileURL } from 'url'
import { BrowserWindow, Menu, app, nativeTheme, net, protocol, shell } from 'electron'
import { IPC_CHANNELS } from '../shared/ipc'
import { AIRuntimeService } from './ai/runtime'
import { registerIpcHandlers } from './ipc'
import { ResearchService } from './research/research'
import { LocalWorkspaceStore } from './storage/store'

// Register custom local asset scheme before app.whenReady()
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'ae-asset',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true
    }
  }
])

let mainWindow: BrowserWindow | null = null

function createNativeMenu(): void {
  const isMac = process.platform === 'darwin'

  const template: Electron.MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: 'AE Studio',
            submenu: [
              { role: 'about' as const, label: '关于 AE Studio' },
              { type: 'separator' as const },
              { role: 'services' as const, label: '服务' },
              { type: 'separator' as const },
              { role: 'hide' as const, label: '隐藏 AE Studio' },
              { role: 'hideOthers' as const, label: '隐藏其他' },
              { role: 'unhide' as const, label: '全部显示' },
              { type: 'separator' as const },
              { role: 'quit' as const, label: '退出 AE Studio' }
            ]
          }
        ]
      : []),
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '拷贝' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' }
      ]
    },
    {
      label: '视图',
      submenu: [
        { role: 'reload', label: '重新加载' },
        { role: 'toggleDevTools', label: '切换开发者工具' },
        { type: 'separator' },
        { role: 'resetZoom', label: '实际大小' },
        { role: 'zoomIn', label: '放大' },
        { role: 'zoomOut', label: '缩小' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: '进入全屏幕' }
      ]
    },
    {
      label: '窗口',
      submenu: [
        { role: 'minimize', label: '最小化' },
        { role: 'zoom', label: '缩放' },
        ...(isMac
          ? [{ type: 'separator' as const }, { role: 'front' as const, label: '前置全部窗口' }]
          : [{ role: 'close' as const, label: '关闭' }])
      ]
    }
  ]

  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function createWindow(): BrowserWindow {
  const isMac = process.platform === 'darwin'

  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1120,
    minHeight: 720,
    show: false,
    title: 'AE Studio',
    backgroundColor: isMac ? '#00000000' : nativeTheme.shouldUseDarkColors ? '#141518' : '#F8F9FB',
    ...(isMac
      ? {
          titleBarStyle: 'hiddenInset',
          trafficLightPosition: { x: 16, y: 15 },
          vibrancy: 'sidebar',
          visualEffectState: 'active'
        }
      : {
          titleBarStyle: 'hidden',
          titleBarOverlay: {
            color: nativeTheme.shouldUseDarkColors ? '#141518' : '#F3F4F6',
            symbolColor: nativeTheme.shouldUseDarkColors ? '#E5E7EB' : '#1F2937',
            height: 40
          }
        }),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  win.on('ready-to-show', () => {
    win.show()
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    win.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  return win
}

app.whenReady().then(() => {
  app.setName('AE Studio')

  const store = new LocalWorkspaceStore(app.getPath('userData'))
  const research = new ResearchService()
  const aiRuntime = new AIRuntimeService(store, research, (event) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(IPC_CHANNELS.AI_STREAM_EVENT, event)
    }
  })

  // Serve locally cached & AI-generated visual assets safely via:
  //   - ae-asset://local/<slug>/<file>  (preferred: avoids Chromium IDNA/Punycode mangling on Chinese slugs)
  //   - ae-asset://<slug>/<file>        (legacy saved URLs: decode Punycode hostname back to Unicode)
  protocol.handle('ae-asset', (request) => {
    try {
      const url = new URL(request.url)
      const segments = url.pathname
        .split('/')
        .filter(Boolean)
        .map((s) => decodeURIComponent(s))

      let slug = ''
      let fileName = ''
      if (url.hostname === 'local' && segments.length >= 2) {
        slug = segments[0]
        fileName = segments[segments.length - 1]
      } else {
        const rawHost = decodeURIComponent(url.hostname)
        slug = domainToUnicode(rawHost) || rawHost
        fileName = segments[segments.length - 1] || ''
      }

      if (!slug || !fileName) {
        return new Response('Invalid asset path', { status: 400 })
      }
      const filePath = store.resolveAssetFilePath(slug, fileName)
      if (!filePath) {
        return new Response('Asset not found', { status: 404 })
      }
      return net.fetch(pathToFileURL(filePath).toString())
    } catch {
      return new Response('Invalid asset URL', { status: 400 })
    }
  })

  registerIpcHandlers(store, aiRuntime, research, () => mainWindow)
  createNativeMenu()

  mainWindow = createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
