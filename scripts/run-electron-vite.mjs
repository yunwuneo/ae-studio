import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import path from 'node:path'

const require = createRequire(import.meta.url)

const APP_FORWARD_FLAGS = new Set([
  '--onboarding-dev',
  '--onboarding',
  '--dev-onboarding',
  '--force-onboarding'
])

function isAppForwardFlag(arg) {
  if (!arg.startsWith('--')) return false
  const eqIdx = arg.indexOf('=')
  const name = (eqIdx >= 0 ? arg.slice(0, eqIdx) : arg).toLowerCase()
  return APP_FORWARD_FLAGS.has(name)
}

function splitArgs(rawArgs) {
  const viteArgs = []
  const electronArgs = []
  let afterSeparator = false

  for (const arg of rawArgs) {
    if (arg === '--') {
      afterSeparator = true
      continue
    }
    if (afterSeparator || isAppForwardFlag(arg)) {
      electronArgs.push(arg)
    } else {
      viteArgs.push(arg)
    }
  }

  return { viteArgs, electronArgs }
}

function resolveElectronViteBin() {
  const pkgPath = require.resolve('electron-vite/package.json')
  const pkg = require(pkgPath)
  const binRel = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin['electron-vite']
  return path.resolve(path.dirname(pkgPath), binRel)
}

const [command = 'dev', ...restArgs] = process.argv.slice(2)
const { viteArgs, electronArgs } = splitArgs(restArgs)
const cliArgs = [command, ...viteArgs]
if (electronArgs.length > 0) {
  cliArgs.push('--', ...electronArgs)
}

const child = spawn(process.execPath, [resolveElectronViteBin(), ...cliArgs], {
  stdio: 'inherit',
  env: process.env
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    if (!child.killed) child.kill(signal)
  })
}

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal)
    return
  }
  process.exit(code ?? 0)
})
