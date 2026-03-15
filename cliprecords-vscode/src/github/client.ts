import * as https from 'https'
import { parseRepoUrl } from '../utils/issue'

export interface Issue {
  number: number
  title: string
  body: string
  state: string
  createdAt: string
}

export interface Comment {
  id: number
  body: string
  createdAt: string
}

interface RawIssue {
  number: number
  title: string
  body: string | null
  state: string
  created_at: string
}

interface RawComment {
  id: number
  body: string
  created_at: string
}

const GITHUB_API_HOST = 'api.github.com'

function httpsRequest(options: https.RequestOptions, body?: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      let data = ''
      res.on('data', (chunk: Buffer) => { data += chunk.toString() })
      res.on('end', () => {
        const statusCode = res.statusCode ?? 0
        if (statusCode === 204) {
          resolve(null)
          return
        }
        try {
          const parsed = JSON.parse(data)
          if (statusCode >= 400) {
            const message = (parsed as { message?: string }).message || data
            const err = new Error(`HTTP ${statusCode}: ${message}`)
            ;(err as NodeJS.ErrnoException & { statusCode: number }).statusCode = statusCode
            reject(err)
          } else {
            resolve(parsed)
          }
        } catch {
          if (statusCode >= 400) {
            const err = new Error(`HTTP ${statusCode}: ${data}`)
            ;(err as NodeJS.ErrnoException & { statusCode: number }).statusCode = statusCode
            reject(err)
          } else {
            resolve(data)
          }
        }
      })
    })
    req.on('error', reject)
    if (body) {
      req.write(body)
    }
    req.end()
  })
}

function makeOptions(
  method: string,
  path: string,
  token: string,
  bodyLength?: number
): https.RequestOptions {
  const headers: Record<string, string> = {
    'Authorization': `Bearer ${token}`,
    'Accept': 'application/vnd.github+json',
    'User-Agent': 'cliprecords-vscode/0.1.0',
    'X-GitHub-Api-Version': '2022-11-28',
  }
  if (bodyLength !== undefined) {
    headers['Content-Type'] = 'application/json'
    headers['Content-Length'] = String(bodyLength)
  }
  return {
    hostname: GITHUB_API_HOST,
    path,
    method,
    headers,
  }
}

function mapIssue(raw: RawIssue): Issue {
  return {
    number: raw.number,
    title: raw.title,
    body: raw.body ?? '',
    state: raw.state,
    createdAt: raw.created_at,
  }
}

function mapComment(raw: RawComment): Comment {
  return {
    id: raw.id,
    body: raw.body,
    createdAt: raw.created_at,
  }
}

export class GitHubClient {
  private owner: string
  private repo: string

  constructor(private token: string, repoUrl: string) {
    const { owner, repo } = parseRepoUrl(repoUrl)
    this.owner = owner
    this.repo = repo
  }

  private get basePath(): string {
    return `/repos/${this.owner}/${this.repo}`
  }

  // Find issue by date, or create if not found
  // date format: "2026-03-16"
  async findOrCreateDailyIssue(date: string): Promise<Issue> {
    const title = `[ClipRecords] ${date}`
    const path = `${this.basePath}/issues?labels=cliprecords-daily&state=open&per_page=100`
    const options = makeOptions('GET', path, this.token)
    const raw = await httpsRequest(options) as RawIssue[]
    const existing = raw.find((i) => i.title === title)
    if (existing) {
      return mapIssue(existing)
    }

    // Create a new issue for today
    const body = `ClipRecords daily board for ${date}`
    const payload = JSON.stringify({ title, body, labels: ['cliprecords-daily'] })
    const createOptions = makeOptions('POST', `${this.basePath}/issues`, this.token, Buffer.byteLength(payload))
    const created = await httpsRequest(createOptions, payload) as RawIssue
    return mapIssue(created)
  }

  // Add comment to issue
  async addComment(issueNumber: number, body: string): Promise<Comment> {
    const payload = JSON.stringify({ body })
    const options = makeOptions(
      'POST',
      `${this.basePath}/issues/${issueNumber}/comments`,
      this.token,
      Buffer.byteLength(payload)
    )
    const raw = await httpsRequest(options, payload) as RawComment
    return mapComment(raw)
  }

  // Get all comments on issue
  async listComments(issueNumber: number): Promise<Comment[]> {
    const path = `${this.basePath}/issues/${issueNumber}/comments?per_page=100`
    const options = makeOptions('GET', path, this.token)
    const raw = await httpsRequest(options) as RawComment[]
    return raw.map(mapComment)
  }

  // Ensure cliprecords-daily label exists
  async ensureLabels(): Promise<void> {
    const path = `${this.basePath}/labels?per_page=100`
    const options = makeOptions('GET', path, this.token)
    let existing: string[] = []
    try {
      const rawLabels = await httpsRequest(options) as Array<{ name: string }>
      existing = rawLabels.map((l) => l.name)
    } catch {
      // If we can't list labels, proceed and let createLabel fail individually
    }

    if (!existing.includes('cliprecords-daily')) {
      try {
        const label = { name: 'cliprecords-daily', color: '0075ca', description: 'ClipRecords daily clipboard board' }
        const payload = JSON.stringify(label)
        const createOptions = makeOptions('POST', `${this.basePath}/labels`, this.token, Buffer.byteLength(payload))
        await httpsRequest(createOptions, payload)
      } catch (err) {
        // Label may already exist (race condition) — ignore 422
        const statusCode = (err as NodeJS.ErrnoException & { statusCode?: number }).statusCode
        if (statusCode !== 422) {
          throw err
        }
      }
    }
  }
}
