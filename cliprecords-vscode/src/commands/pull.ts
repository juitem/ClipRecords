import * as https from 'https'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import * as vscode from 'vscode'
import { StatusBarManager } from '../statusbar'
import { isConfigured, getConfig, getToken } from '../config'
import { GitHubClient } from '../github/client'
import { decodeBody, parseRepoUrl } from '../utils/issue'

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

export async function pullCommand(
  context: vscode.ExtensionContext,
  statusBar: StatusBarManager
): Promise<void> {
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

    statusBar.setText('pulling')

    const token = await getToken(context)
    if (!token) {
      statusBar.setText('error')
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

    const issue = await findTodayIssue(token, owner, repo, title)

    if (!issue) {
      statusBar.setText('idle')
      await vscode.window.showWarningMessage('No clipboard board for today')
      return
    }

    const comments = await client.listComments(issue.number)

    if (!comments || comments.length === 0) {
      statusBar.setText('idle')
      await vscode.window.showWarningMessage('No records today')
      return
    }

    const latest = comments[comments.length - 1]
    const decoded = decodeBody(latest.body)

    if (!decoded) {
      statusBar.setText('error')
      await vscode.window.showErrorMessage('ClipRecords: Failed to parse clipboard record')
      return
    }

    const saveDir = config.savePath
      ? config.savePath.replace(/^~/, os.homedir())
      : os.homedir()

    if (decoded.meta.content_type === 'file') {
      fs.mkdirSync(saveDir, { recursive: true })
      const buffer = Buffer.from(decoded.content, 'base64')
      const filePath = path.join(saveDir, decoded.meta.filename ?? 'cliprecords_file')
      fs.writeFileSync(filePath, buffer)
      await vscode.env.clipboard.writeText(filePath)

      statusBar.setText('success', `File saved from ${decoded.meta.device}`)
      await vscode.window.showInformationMessage(`File saved: ${filePath}`)
    } else {
      // content_type === 'text'
      await vscode.env.clipboard.writeText(decoded.content)

      let infoMessage = `ClipRecords: Pulled from ${decoded.meta.device}`

      if (config.savePath) {
        fs.mkdirSync(saveDir, { recursive: true })
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
        const filename = `${timestamp}_${decoded.meta.device}.txt`
        const filePath = path.join(saveDir, filename)
        fs.writeFileSync(filePath, decoded.content, 'utf-8')
        infoMessage += ` (also saved to ${filePath})`
      }

      statusBar.setText('success', `Pulled from ${decoded.meta.device}`)
      await vscode.window.showInformationMessage(infoMessage)
    }
  } catch (err) {
    statusBar.setText('error')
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
