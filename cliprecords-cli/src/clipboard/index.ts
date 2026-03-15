import { execFile, spawn } from 'child_process'
import { promisify } from 'util'

const execFileAsync = promisify(execFile)

export interface ClipboardContent {
  content: string
  mimeType: string
}

async function tryExec(cmd: string, args: string[]): Promise<{ ok: boolean; stdout: string }> {
  try {
    const { stdout } = await execFileAsync(cmd, args, { maxBuffer: 10 * 1024 * 1024 })
    return { ok: true, stdout: stdout }
  } catch {
    return { ok: false, stdout: '' }
  }
}

async function trySpawnWrite(cmd: string, args: string[], input: string): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args)
    child.stdin.write(input, 'utf-8')
    child.stdin.end()
    child.on('close', (code) => resolve(code === 0))
    child.on('error', () => resolve(false))
  })
}

async function readMacOS(): Promise<{ ok: boolean; content: string }> {
  const result = await tryExec('pbpaste', [])
  return { ok: result.ok, content: result.stdout }
}

async function writeMacOS(text: string): Promise<boolean> {
  return trySpawnWrite('pbcopy', [], text)
}

async function readLinux(): Promise<{ ok: boolean; content: string }> {
  // Try xclip first
  const xclip = await tryExec('xclip', ['-selection', 'clipboard', '-o'])
  if (xclip.ok) return { ok: true, content: xclip.stdout }

  // Try xsel
  const xsel = await tryExec('xsel', ['--clipboard', '--output'])
  if (xsel.ok) return { ok: true, content: xsel.stdout }

  // Try wl-paste (Wayland)
  const wl = await tryExec('wl-paste', ['--no-newline'])
  if (wl.ok) return { ok: true, content: wl.stdout }

  return { ok: false, content: '' }
}

async function writeLinux(text: string): Promise<boolean> {
  // Try xclip first
  const xclipOk = await trySpawnWrite('xclip', ['-selection', 'clipboard'], text)
  if (xclipOk) return true

  // Try xsel
  const xselOk = await trySpawnWrite('xsel', ['--clipboard', '--input'], text)
  if (xselOk) return true

  // Try wl-copy (Wayland)
  const wlOk = await trySpawnWrite('wl-copy', [], text)
  if (wlOk) return true

  return false
}

async function readWindows(): Promise<{ ok: boolean; content: string }> {
  const result = await tryExec('powershell', [
    '-NoProfile', '-NonInteractive', '-Command', 'Get-Clipboard',
  ])
  return { ok: result.ok, content: result.stdout }
}

async function writeWindows(text: string): Promise<boolean> {
  return trySpawnWrite(
    'powershell',
    ['-NoProfile', '-NonInteractive', '-Command', `Set-Clipboard -Value @'\n${text}\n'@`],
    ''
  )
}

export async function read(): Promise<ClipboardContent> {
  const platform = process.platform

  let result: { ok: boolean; content: string }

  if (platform === 'darwin') {
    result = await readMacOS()
  } else if (platform === 'linux') {
    result = await readLinux()
  } else if (platform === 'win32') {
    result = await readWindows()
  } else {
    throw new Error(`Unsupported platform: ${platform}`)
  }

  if (!result.ok) {
    throw new Error(
      `Failed to read clipboard on ${platform}. ` +
      (platform === 'linux'
        ? 'Make sure xclip, xsel, or wl-clipboard is installed.'
        : 'Check clipboard access permissions.')
    )
  }

  return {
    content: result.content,
    mimeType: 'text/plain',
  }
}

export async function write(text: string): Promise<void> {
  const platform = process.platform

  let ok: boolean

  if (platform === 'darwin') {
    ok = await writeMacOS(text)
  } else if (platform === 'linux') {
    ok = await writeLinux(text)
  } else if (platform === 'win32') {
    ok = await writeWindows(text)
  } else {
    throw new Error(`Unsupported platform: ${platform}`)
  }

  if (!ok) {
    throw new Error(
      `Failed to write to clipboard on ${platform}. ` +
      (platform === 'linux'
        ? 'Make sure xclip, xsel, or wl-clipboard is installed.'
        : 'Check clipboard access permissions.')
    )
  }
}
