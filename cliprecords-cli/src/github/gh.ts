import { execFile } from 'child_process'
import { promisify } from 'util'
import { Config, parseRepoUrl } from '../config/index'
import { GithubClient, Comment, Issue } from './index'

const execFileAsync = promisify(execFile)

// ── Internal raw types ────────────────────────────────────────────────────────

interface GhIssueJson {
  number: number
  title: string
  body: string | null
  state: string
  createdAt: string
}

interface GhApiComment {
  id: number
  body: string
  created_at: string
}

// ── Helpers ───────────────────────────────────────────────────────────────────

async function runGh(...args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('gh', args, { maxBuffer: 10 * 1024 * 1024 })
  return stdout.trim()
}

function mapGhIssue(raw: GhIssueJson): Issue {
  return {
    number: raw.number,
    title: raw.title,
    body: raw.body ?? '',
    state: raw.state === 'CLOSED' || raw.state === 'closed' ? 'closed' : 'open',
    createdAt: raw.createdAt,
  }
}

function mapApiComment(raw: GhApiComment): Comment {
  return {
    id: raw.id,
    body: raw.body,
    createdAt: raw.created_at,
  }
}

// ── GhClient ──────────────────────────────────────────────────────────────────

export class GhClient implements GithubClient {
  private owner: string
  private repo: string

  constructor(config: Config) {
    const { owner, repo } = parseRepoUrl(config.repoUrl)
    this.owner = owner
    this.repo = repo
  }

  private get repoArg(): string {
    return `${this.owner}/${this.repo}`
  }

  // ── Daily board management ────────────────────────────────────────────────

  async findOrCreateDailyIssue(date: string): Promise<Issue> {
    const title = `[ClipRecords] ${date}`

    // Try to find existing open issue for this date
    const searchOutput = await runGh(
      'issue', 'list',
      '--repo', this.repoArg,
      '--label', 'cliprecords-daily',
      '--state', 'open',
      '--search', title,
      '--json', 'number,title,body,state,createdAt',
      '--limit', '10',
    )

    if (searchOutput) {
      const issues: GhIssueJson[] = JSON.parse(searchOutput)
      const match = issues.find((i) => i.title === title)
      if (match) {
        return mapGhIssue(match)
      }
    }

    // Create a new daily issue
    const createOutput = await runGh(
      'issue', 'create',
      '--repo', this.repoArg,
      '--title', title,
      '--label', 'cliprecords-daily',
      '--body', `Daily clipboard board for ${date}`,
    )

    // Output is the issue URL: https://github.com/owner/repo/issues/123
    const urlMatch = createOutput.match(/\/issues\/(\d+)/)
    if (!urlMatch) {
      throw new Error(`Could not parse issue number from gh output: ${createOutput}`)
    }
    const issueNumber = parseInt(urlMatch[1], 10)
    return this.getIssue(issueNumber)
  }

  private async getIssue(number: number): Promise<Issue> {
    const output = await runGh(
      'issue', 'view', String(number),
      '--repo', this.repoArg,
      '--json', 'number,title,body,state,createdAt',
    )
    const raw: GhIssueJson = JSON.parse(output)
    return mapGhIssue(raw)
  }

  // ── Comment management ────────────────────────────────────────────────────

  async addComment(issueNumber: number, body: string): Promise<Comment> {
    // gh issue comment returns the comment URL; we then fetch the comment list
    // to get the newly created comment object.
    await runGh(
      'issue', 'comment', String(issueNumber),
      '--repo', this.repoArg,
      '--body', body,
    )

    // Return the last comment (the one we just added)
    const comments = await this.listComments(issueNumber)
    if (comments.length === 0) {
      throw new Error('Comment was posted but could not be retrieved.')
    }
    return comments[comments.length - 1]
  }

  async listComments(issueNumber: number): Promise<Comment[]> {
    // gh CLI doesn't have a direct `list comments` command; use `gh api` instead.
    const output = await runGh(
      'api',
      `/repos/${this.owner}/${this.repo}/issues/${issueNumber}/comments`,
      '--paginate',
    )

    if (!output) return []

    // gh api --paginate may return multiple JSON arrays concatenated; handle both
    let raw: GhApiComment[]
    try {
      raw = JSON.parse(output) as GhApiComment[]
    } catch {
      // Paginated output sometimes produces multiple arrays on separate lines
      const combined = `[${output.replace(/\]\s*\[/g, ',')}]`
      raw = JSON.parse(combined) as GhApiComment[]
    }

    return raw.map(mapApiComment)
  }

  // ── Label setup ───────────────────────────────────────────────────────────

  async ensureLabels(): Promise<void> {
    try {
      await runGh(
        'label', 'create', 'cliprecords-daily',
        '--repo', this.repoArg,
        '--color', '0075ca',
        '--description', 'Daily clipboard board',
        '--force',
      )
    } catch {
      // Label already exists or non-fatal error — continue
    }
  }
}
