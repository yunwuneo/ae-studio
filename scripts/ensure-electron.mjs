import { execFileSync } from 'child_process'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)
const electronPkgPath = require.resolve('electron/package.json')
const electronDir = path.dirname(electronPkgPath)
const pathTxt = path.join(electronDir, 'path.txt')
const distDir = path.join(electronDir, 'dist')

if (fs.existsSync(pathTxt) && fs.existsSync(path.join(distDir, 'version'))) {
  console.log('Electron binary already intact:', fs.readFileSync(pathTxt, 'utf-8').trim())
  process.exit(0)
}

const { version } = JSON.parse(fs.readFileSync(electronPkgPath, 'utf-8'))
const cacheBase =
  process.platform === 'darwin'
    ? path.join(os.homedir(), 'Library', 'Caches', 'electron')
    : path.join(os.homedir(), '.cache', 'electron')

const zipName = `electron-v${version}-${process.platform}-${process.arch}.zip`
let foundZip = ''

if (fs.existsSync(cacheBase)) {
  for (const entry of fs.readdirSync(cacheBase)) {
    const candidate = path.join(cacheBase, entry, zipName)
    if (fs.existsSync(candidate)) {
      foundZip = candidate
      break
    }
  }
}

if (!foundZip) {
  console.error(`未在缓存目录 ${cacheBase} 中找到 ${zipName}，请先运行 electron/install.js 下载缓存。`)
  process.exit(1)
}

fs.rmSync(distDir, { recursive: true, force: true })
fs.mkdirSync(distDir, { recursive: true })
execFileSync('unzip', ['-q', '-o', foundZip, '-d', distDir], { stdio: 'inherit' })

const relBin =
  process.platform === 'darwin'
    ? 'Electron.app/Contents/MacOS/Electron'
    : process.platform === 'win32'
      ? 'electron.exe'
      : 'electron'

fs.writeFileSync(pathTxt, relBin, 'utf-8')
console.log('已通过系统 unzip 修复 Electron 二进制:', path.join(distDir, relBin))
