import * as https from 'https'
import * as vscode from 'vscode'
import { isConfigured, getConfig, getToken } from '../config'
import { GitHubClient, Comment } from '../github/client'
import { decodeBody, formatDate, parseRepoUrl } from '../utils/issue'

interface QuickPickCommentItem extends vscode.QuickPickItem {
  comment: Comment
  content: string
}

interface FoundIssue {
  number: number
  title: string
}

function findTodayIssue(
  token: string,
  owner: string,
  repo: string,
  title: string
): Promise<FoundIssue | null> {
  return new Promise((resolve, reject) => {
    const options: https.RequestOptions = {
      hostname: 'api.github.com',
      path: `/repos/${owner}/${repo}/issues?labels=cliprecords-daily&state=open&per_page=100`,
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/vnd.github+json',
        'User-Agent': 'cliprecords-vscode/0.1.0',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    }
    const req = https.request(options, (res) => {
      let data = ''
      res.on('data', (chunk: Buffer) => { data += chunk.toString() })
      res.on('end', () => {
        const statusCode = res.statusCode ?? 0
        if (statusCode >= 400) {
          const err = new Error(`HTTP ${statusCode}: ${data}`)
          ;(err as NodeJS.ErrnoException & { statusCode: number }).statusCode = statusCode
          reject(err)
          return
        }
        try {
          const issues = JSON.parse(data) as Array<{ number: number; title: string }>
          const found = issues.find((i) => i.title === title) ?? null
          resolve(found)
        } catch (e) {
          reject(e)
        }
      })
    })
    req.on('error', reject)
    req.end()
  })
}

export async function listCommand(context: vscode.ExtensionContext): Promise<void> {
  try {
    const configured = await isConfigured(context)
    if (!configured) {
      const action = await vscode.window.showErrorMessage(
        "ClipRecords is not configured. Please run 'ClipRecords: Configure' first.",
        'Configure Now'
      )
      if (action === 'Configure Now') {
        await vscode.commands.executeCommand('cliprecords.configure')
      }
      return
    }

    const token = await getToken(context)
    if (!token) {
      await vscode.window.showErrorMessage(
        "Please configure your GitHub token first. Run 'ClipRecords: Configure'"
      )
      return
    }

    const config = getConfig()
    const { owner, repo } = parseRepoUrl(config.repoUrl)
    const client = new GitHubClient(token, config.repoUrl)

    const today = new Date().toISOString().split('T')[0]
    const title = `[ClipRecords] ${today}`

    await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: 'ClipRecords: Loading records...',
        cancellable: false,
      },
      async () => {
        const issue = await findTodayIssue(token, owner, repo, title)

        if (!issue) {
          await vscode.window.showWarningMessage('No clipboard board for today')
          return
        }

        const comments = await client.listComments(issue.number)

        if (!comments || comments.length === 0) {
          await vscode.window.showWarningMessage('No records today')
          return
        }

        const items: QuickPickCommentItem[] = comments.map((comment) => {
          const decoded = decodeBody(comment.body)
          const content = decoded ? decoded.content : comment.body
          const meta = decoded ? decoded.meta : null
          const device = meta ? meta.device : 'unknown'
          const timeStr = formatDate(comment.createdAt)
          const contentPreview = content.slice(0, 80).replace(/\n/g, ' ')

          return {
            label: `$(comment) ${timeStr}`,
            description: device,
            detail: contentPreview,
            comment,
            content,
          }
        })

        const selected = await vscode.window.showQuickPick(items, {
          title: 'ClipRecords — Select to copy',
          matchOnDescription: true,
          matchOnDetail: true,
          placeHolder: 'Search clipboard records...',
        })

        if (selected) {
          await vscode.env.clipboard.writeText(selected.content)
          await vscode.window.showInformationMessage(
            `ClipRecords: Copied to clipboard`
          )
        }
      }
    )
  } catch (err) {
    const error = err as Error & { statusCode?: number }
    if (error.statusCode === 401 || error.statusCode === 403) {
      await vscode.window.showErrorMessage(
        'ClipRecords: Invalid token. Please reconfigure.',
        'Reconfigure'
      ).then((action) => {
        if (action === 'Reconfigure') {
          vscode.commands.executeCommand('cliprecords.configure')
        }
      })
    } else {
      await vscode.window.showErrorMessage(
        `ClipRecords: Failed to connect to GitHub: ${error.message}`
      )
    }
  }
}
