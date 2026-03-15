import { Config, parseRepoUrl } from '../config/index'
import { GithubClient, Comment, Issue } from './index'

// ── Internal raw types ────────────────────────────────────────────────────────

interface ApiIssue {
  number: number
  title: string
  body: string | null
  state: string
  created_at: string
}

interface ApiComment {
  id: number
  body: string
  created_at: string
}

interface ApiLabel {
  name: string
}

// ── ApiClient ─────────────────────────────────────────────────────────────────

export class ApiClient implements GithubClient {
  private token: string
  private owner: string
  private repo: string

  constructor(config: Config) {
    this.token = config.token
    const { owner, repo } = parseRepoUrl(config.repoUrl)
    this.owner = owner
    this.repo = repo
  }

  private get basePath(): string {
    return `/repos/${this.owner}/${this.repo}`
  }

  private async githubFetch(urlPath: string, options?: RequestInit): Promise<unknown> {
    const url = `https://api.github.com${urlPath}`
    const response = await fetch(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
        ...(options?.headers as Record<string, string> | undefined),
      },
    })

    if (!response.ok) {
      const body = await response.text()
      throw new Error(`GitHub API error: ${response.status} ${response.statusText}\n${body}`)
    }

    if (response.status === 204) {
      return null
    }

    return response.json()
  }

  private mapIssue(raw: ApiIssue): Issue {
    return {
      number: raw.number,
      title: raw.title,
      body: raw.body ?? '',
      state: raw.state === 'closed' ? 'closed' : 'open',
      createdAt: raw.created_at,
    }
  }

  private mapComment(raw: ApiComment): Comment {
    return {
      id: raw.id,
      body: raw.body,
      createdAt: raw.created_at,
    }
  }

  // ── Daily board management ────────────────────────────────────────────────

  async findOrCreateDailyIssue(date: string): Promise<Issue> {
    const title = `[ClipRecords] ${date}`

    // Search for an existing open issue with this exact title
    const query = new URLSearchParams({
      labels: 'cliprecords-daily',
      state: 'open',
      per_page: '50',
      sort: 'created',
      direction: 'desc',
    })

    const issues = (await this.githubFetch(
      `${this.basePath}/issues?${query.toString()}`
    )) as ApiIssue[]

    const match = issues.find((i) => i.title === title)
    if (match) {
      return this.mapIssue(match)
    }

    // Create a new daily issue
    const created = (await this.githubFetch(`${this.basePath}/issues`, {
      method: 'POST',
      body: JSON.stringify({
        title,
        body: `Daily clipboard board for ${date}`,
        labels: ['cliprecords-daily'],
      }),
    })) as ApiIssue

    return this.mapIssue(created)
  }

  // ── Comment management ────────────────────────────────────────────────────

  async addComment(issueNumber: number, body: string): Promise<Comment> {
    const raw = (await this.githubFetch(
      `${this.basePath}/issues/${issueNumber}/comments`,
      {
        method: 'POST',
        body: JSON.stringify({ body }),
      }
    )) as ApiComment

    return this.mapComment(raw)
  }

  async listComments(issueNumber: number): Promise<Comment[]> {
    const raw = (await this.githubFetch(
      `${this.basePath}/issues/${issueNumber}/comments?per_page=100`
    )) as ApiComment[]

    return raw.map((c) => this.mapComment(c))
  }

  // ── Label setup ───────────────────────────────────────────────────────────

  async ensureLabels(): Promise<void> {
    // Check if label already exists
    let existingLabels: ApiLabel[] = []
    try {
      existingLabels = (await this.githubFetch(
        `${this.basePath}/labels?per_page=100`
      )) as ApiLabel[]
    } catch {
      // If listing fails, attempt creation anyway
    }

    const existingNames = new Set(existingLabels.map((l) => l.name))

    if (!existingNames.has('cliprecords-daily')) {
      try {
        await this.githubFetch(`${this.basePath}/labels`, {
          method: 'POST',
          body: JSON.stringify({
            name: 'cliprecords-daily',
            color: '0075ca',
            description: 'Daily clipboard board',
          }),
        })
      } catch {
        // Label may have been created by a concurrent request — ignore
      }
    }
  }
}
