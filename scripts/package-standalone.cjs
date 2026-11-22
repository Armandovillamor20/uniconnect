const { cpSync, existsSync } = require('node:fs')

cpSync('.next/static', '.next/standalone/.next/static', { recursive: true })
cpSync('public', '.next/standalone/public', { recursive: true })

// Next traces the Sharp addon on Windows but can omit its adjacent DLLs.
if (process.platform === 'win32') {
  const packageDir = 'node_modules/@img/sharp-win32-' + process.arch
  if (existsSync(packageDir)) {
    cpSync(packageDir, '.next/standalone/' + packageDir, { recursive: true })
  }
}
