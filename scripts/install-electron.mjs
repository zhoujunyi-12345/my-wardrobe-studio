import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const electronDir = dirname(require.resolve('electron/package.json'))
const platformBinary =
  process.platform === 'darwin'
    ? 'Electron.app/Contents/MacOS/Electron'
    : process.platform === 'win32'
      ? 'electron.exe'
      : 'electron'
const expectedBinary = join(electronDir, 'dist', platformBinary)

if (!existsSync(expectedBinary)) {
  console.log('[我的衣柜] 正在准备 Electron 桌面运行时…')
  const installer = join(electronDir, 'install.js')
  let result = spawnSync(process.execPath, [installer], {
    stdio: 'inherit',
    env: process.env
  })

  if (result.status !== 0 && !process.env.ELECTRON_MIRROR) {
    console.warn('[我的衣柜] 官方地址下载失败，改用国内 Electron 镜像重试…')
    result = spawnSync(process.execPath, [installer], {
      stdio: 'inherit',
      env: {
        ...process.env,
        ELECTRON_MIRROR: 'https://npmmirror.com/mirrors/electron/'
      }
    })
  }

  if (result.status !== 0) {
    console.error(
      '[我的衣柜] Electron 运行时准备失败。请检查网络后重新执行 pnpm install。'
    )
    process.exit(result.status ?? 1)
  }
}
