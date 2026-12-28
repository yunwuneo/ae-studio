import fs from 'node:fs'
import os from 'node:os'
import path from 'path'
import { Readable } from 'node:stream'
import { domainToUnicode, pathToFileURL } from 'url'
import { BrowserWindow, Menu, app, nativeTheme, protocol, shell } from 'electron'
import { IPC_CHANNELS } from '../shared/ipc'
import { AIRuntimeService } from './ai/runtime'
import { registerIpcHandlers } from './ipc'
import { parseLaunchContext } from './launchOptions'
import { ResearchService } from './research/research'
import { RASTER_MIME_TYPES } from './research/safeFetch'
import {
  CLIENT_ASSET_NAMESPACE,
  isSinglePathSegment,
  LIBRARY_ASSET_NAMESPACE
} from './storage/libraryFiles'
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

  const devUrl = process.env.ELECTRON_RENDERER_URL
  const rendererFile = path.join(__dirname, '../renderer/index.html')
  const appUrl = devUrl ? new URL(devUrl) : pathToFileURL(rendererFile)
  const preventExternalNavigation = (event: { url: string; preventDefault(): void }) => {
    try {
      const target = new URL(event.url)
      const isAppNavigation = devUrl
        ? target.protocol === appUrl.protocol && target.origin === appUrl.origin
        : target.protocol === 'file:' && target.host === appUrl.host && target.pathname === appUrl.pathname
      if (isAppNavigation) return
    } catch {
      // Invalid navigation URLs are blocked as well.
    }
    event.preventDefault()
  }
  win.webContents.on('will-navigate', preventExternalNavigation)
  win.webContents.on('will-redirect', preventExternalNavigation)

  if (devUrl) {
    win.loadURL(devUrl)
  } else {
    win.loadFile(rendererFile)
  }

  return win
}

app.whenReady().then(() => {
  app.setName('AE Studio')

  const launchContext = parseLaunchContext()
  let ephemeralBaseDir: string | null = null
  const cleanupEphemeralDir = (): void => {
    if (!ephemeralBaseDir) return
    const target = ephemeralBaseDir
    ephemeralBaseDir = null
    try {
      fs.rmSync(target, { recursive: true, force: true })
    } catch (err) {
      console.warn('[AE Studio] Failed to clean up ephemeral onboarding dev dir:', err)
    }
  }
  if (launchContext.onboardingDevMode) {
    ephemeralBaseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ae-studio-onboarding-dev-'))
    console.info(
      `[AE Studio] Onboarding Dev Mode enabled (${launchContext.launchFlags.join(', ')}). Ignoring local workspace data; using ephemeral dir: ${ephemeralBaseDir}`
    )
    app.once('will-quit', cleanupEphemeralDir)
    process.once('exit', cleanupEphemeralDir)
  }

  const store = new LocalWorkspaceStore(ephemeralBaseDir ?? app.getPath('userData'))
  const research = new ResearchService()
  const aiRuntime = new AIRuntimeService(store, research, (event) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(IPC_CHANNELS.AI_STREAM_EVENT, event)
    }
  })

  // Serve locally cached & AI-generated visual assets safely via:
  //   - ae-asset://local/<slug>/<file>  (preferred: avoids Chromium IDNA/Punycode mangling on Chinese slugs)
  //   - ae-asset://<slug>/<file>        (legacy saved URLs: decode Punycode hostname back to Unicode)
  protocol.handle('ae-asset', async (request) => {
    const headers = new Headers({
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox"
    })
    const error = (message: string, status: number) =>
      new Response(request.method === 'HEAD' ? null : message, { status, headers })

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      headers.set('Allow', 'GET, HEAD')
      return error('Method not allowed', 405)
    }
    let file: fs.promises.FileHandle | undefined
    try {
      const url = new URL(request.url)
      const segments = url.pathname.slice(1).split('/').map(decodeURIComponent)
      const isLocal = url.hostname === 'local'
      if (url.protocol !== 'ae-asset:' || url.username || url.password || url.port ||
          !url.pathname.startsWith('/') || segments.length !== (isLocal ? 2 : 1)) {
        return error('Invalid asset URL', 400)
      }
      const rawHost = decodeURIComponent(url.hostname)
      const slug = isLocal ? segments[0] : domainToUnicode(rawHost) || rawHost
      const fileName = segments[isLocal ? 1 : 0]
      if (!isSinglePathSegment(slug) || !isSinglePathSegment(fileName) ||
          (!isLocal && (slug === LIBRARY_ASSET_NAMESPACE || slug === CLIENT_ASSET_NAMESPACE))) {
        return error('Invalid asset path', 400)
      }
      const contentType = RASTER_MIME_TYPES.get(path.extname(fileName).toLowerCase())
      if (!contentType) return error('Unsupported asset type', 415)

      const filePath = store.resolveAssetFilePath(slug, fileName)
      if (!filePath) return error('Asset not found', 404)
      file = await fs.promises.open(filePath, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK | fs.constants.O_NOFOLLOW)
      const stat = await file.stat()
      if (!stat.isFile()) return error('Asset not found', 404)
      headers.set('Content-Type', contentType)
      headers.set('Content-Length', String(stat.size))
      if (slug === LIBRARY_ASSET_NAMESPACE || slug === CLIENT_ASSET_NAMESPACE) {
        headers.set('Cache-Control', 'private, max-age=86400, immutable')
      }
      if (request.method === 'HEAD' || stat.size === 0) return new Response(null, { headers })
      const stream = file.createReadStream({ end: stat.size - 1 })
      const response = new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, { headers })
      file = undefined
      return response
    } catch (failure) {
      headers.delete('Content-Length')
      headers.delete('Cache-Control')
      headers.set('Content-Type', 'text/plain; charset=utf-8')
      return (failure as NodeJS.ErrnoException).code
        ? error('Asset not found', 404)
        : error('Invalid asset URL', 400)
    } finally {
      await file?.close().catch(() => {})
    }
  })

  registerIpcHandlers(store, aiRuntime, research, () => mainWindow, launchContext)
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
