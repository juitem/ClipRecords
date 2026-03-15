import { execFile } from 'child_process'
import { promisify } from 'util'
import { Config } from '../config/index'

const execFileAsync = promisify(execFile)

// ── Domain types ─────────────────────────────────────────────────────────────

export interface Comment {
  id: number
  body: string
  createdAt: string
}

export interface Issue {
  number: number
  title: string
  body: string
  state: 'open' | 'closed'
  createdAt: string
}

// ── Client interface ──────────────────────────────────────────────────────────

export interface GithubClient {
  /** Find today's daily board issue, or create it if it doesn't exist yet. */
  findOrCreateDailyIssue(date: string): Promise<Issue>

  /** Add a comment (clipboard record) to the given issue. */
  addComment(issueNumber: number, body: string): Promise<Comment>

  /** List all comments on the given issue, oldest first. */
  listComments(issueNumber: number): Promise<Comment[]>

  /** Ensure the `cliprecords-daily` label exists in the repository. */
  ensureLabels(): Promise<void>
}

// ── Factory ───────────────────────────────────────────────────────────────────

async function isGhAvailable(): Promise<boolean> {
  try {
    await execFileAsync('gh', ['--version'])
    return true
  } catch {
    return false
  }
}

export async function createClient(config: Config): Promise<GithubClient> {
  if (config.useGhCli) {
    const available = await isGhAvailable()
    if (available) {
      const { GhClient } = await import('./gh')
      return new GhClient(config)
    }
  }

  if (!config.token) {
    throw new Error(
      'No GitHub token configured. Run `clipr config --set-token` or set CLIPRECORDS_TOKEN env var.\n' +
        'Alternatively, install gh CLI and run `gh auth login`.'
    )
  }

  const { ApiClient } = await import('./api')
  return new ApiClient(config)
}
