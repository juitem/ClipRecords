import * as fs from 'fs'
import * as path from 'path'
import * as os from 'os'

export interface Config {
  repoUrl: string      // e.g. "https://github.com/juitem/ClipRecords"
  token: string
  device: string
  useGhCli: boolean
  savePath: string     // e.g. "~/Downloads/cliprecords" — empty string means disabled
  maxFileSize: number  // bytes, default 48000
}

const CONFIG_DIR = path.join(os.homedir(), '.cliprecords')
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json')

const DEFAULTS: Config = {
  repoUrl: '',
  token: '',
  device: os.hostname(),
  useGhCli: true,
  savePath: '',
  maxFileSize: 48000,
}

/**
 * Parse a repoUrl into owner and repo components.
 * Handles:
 *   https://github.com/owner/repo
 *   https://github.com/owner/repo.git
 *   git@github.com:owner/repo.git
 *   owner/repo  (shorthand)
 * Throws if unparseable.
 */
export function parseRepoUrl(repoUrl: string): { owner: string; repo: string } {
  if (!repoUrl) {
    throw new Error('repoUrl is not configured. Run: clipr config --set-repo-url <url>')
  }

  // git@github.com:owner/repo.git
  const sshMatch = repoUrl.match(/^git@[^:]+:([^/]+)\/(.+?)(?:\.git)?$/)
  if (sshMatch) {
    return { owner: sshMatch[1], repo: sshMatch[2] }
  }

  // https://github.com/owner/repo or https://github.com/owner/repo.git
  const httpsMatch = repoUrl.match(/^https?:\/\/[^/]+\/([^/]+)\/(.+?)(?:\.git)?$/)
  if (httpsMatch) {
    return { owner: httpsMatch[1], repo: httpsMatch[2] }
  }

  // owner/repo shorthand
  const shorthandMatch = repoUrl.match(/^([^/]+)\/([^/]+?)(?:\.git)?$/)
  if (shorthandMatch) {
    return { owner: shorthandMatch[1], repo: shorthandMatch[2] }
  }

  throw new Error(`Cannot parse repoUrl: "${repoUrl}". Expected formats: https://github.com/owner/repo, git@github.com:owner/repo.git, or owner/repo`)
}

function readConfigFile(): Partial<Config> {
  try {
    if (!fs.existsSync(CONFIG_FILE)) {
      return {}
    }
    const raw = fs.readFileSync(CONFIG_FILE, 'utf-8')
    return JSON.parse(raw) as Partial<Config>
  } catch {
    return {}
  }
}

export function getConfig(): Config {
  const fileConfig = readConfigFile()

  // Determine repoUrl: CLIPRECORDS_REPO_URL → CLIPRECORDS_OWNER+CLIPRECORDS_REPO → config file
  let repoUrl = ''
  if (process.env['CLIPRECORDS_REPO_URL']) {
    repoUrl = process.env['CLIPRECORDS_REPO_URL']
  } else if (process.env['CLIPRECORDS_OWNER'] && process.env['CLIPRECORDS_REPO']) {
    repoUrl = `https://github.com/${process.env['CLIPRECORDS_OWNER']}/${process.env['CLIPRECORDS_REPO']}`
  } else if (process.env['CLIPRECORDS_OWNER'] && fileConfig.repoUrl) {
    // Override only the owner portion, keep repo from config file
    try {
      const parsed = parseRepoUrl(fileConfig.repoUrl)
      repoUrl = `https://github.com/${process.env['CLIPRECORDS_OWNER']}/${parsed.repo}`
    } catch {
      repoUrl = fileConfig.repoUrl
    }
  } else {
    repoUrl = fileConfig.repoUrl || DEFAULTS.repoUrl
  }

  return {
    repoUrl,
    token: process.env['CLIPRECORDS_TOKEN'] || process.env['GITHUB_TOKEN'] || fileConfig.token || DEFAULTS.token,
    device: process.env['CLIPRECORDS_DEVICE'] || fileConfig.device || DEFAULTS.device,
    useGhCli: fileConfig.useGhCli ?? DEFAULTS.useGhCli,
    savePath: process.env['CLIPRECORDS_SAVE_PATH'] || fileConfig.savePath || DEFAULTS.savePath,
    maxFileSize: fileConfig.maxFileSize ?? DEFAULTS.maxFileSize,
  }
}

export function saveConfig(updates: Partial<Config>): { ok: boolean; error?: string } {
  try {
    if (!fs.existsSync(CONFIG_DIR)) {
      fs.mkdirSync(CONFIG_DIR, { recursive: true })
    }

    const existing = readConfigFile()
    const merged = { ...existing, ...updates }
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(merged, null, 2), 'utf-8')
    return { ok: true }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return { ok: false, error: `Failed to save config: ${message}` }
  }
}

export function getConfigFilePath(): string {
  return CONFIG_FILE
}
