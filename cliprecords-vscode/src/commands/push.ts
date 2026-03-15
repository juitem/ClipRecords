import * as vscode from 'vscode'
import * as fs from 'fs'
import * as path from 'path'
import { StatusBarManager } from '../statusbar'
import { isConfigured, getConfig, getToken, getDevice } from '../config'
import { GitHubClient } from '../github/client'
import { encodeBody, guessMimeType } from '../utils/issue'

export async function pushCommand(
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

    const clipText = await vscode.env.clipboard.readText()
    if (!clipText || clipText.trim() === '') {
      await vscode.window.showWarningMessage('Clipboard is empty')
      return
    }

    statusBar.setText('pushing')

    const token = await getToken(context)
    if (!token) {
      statusBar.setText('error')
      await vscode.window.showErrorMessage(
        "Please configure your GitHub token first. Run 'ClipRecords: Configure'"
      )
      return
    }

    const config = getConfig()
    const device = getDevice()
    const client = new GitHubClient(token, config.repoUrl)

    // Ensure required label exists
    try {
      await client.ensureLabels()
    } catch (err) {
      console.error('ClipRecords: Failed to ensure labels:', err)
    }

    const today = new Date().toISOString().split('T')[0]
    const issue = await client.findOrCreateDailyIssue(today)

    const timestamp = new Date().toISOString()
    const commentBody = encodeBody(clipText, {
      device,
      content_type: 'text',
      content_size: Buffer.byteLength(clipText, 'utf8'),
      mime_type: 'text/plain',
      timestamp,
    })

    await client.addComment(issue.number, commentBody)

    statusBar.setText('success', 'Pushed!')
    await vscode.window.showInformationMessage(
      `Pushed to #${issue.number} ([ClipRecords] ${today})`
    )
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

export async function pushFileCommand(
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

    const uris = await vscode.window.showOpenDialog({ canSelectMany: false })
    if (!uris || uris.length === 0) {
      return
    }

    const uri = uris[0]
    const config = getConfig()
    const fileBuffer = fs.readFileSync(uri.fsPath)

    if (fileBuffer.byteLength > config.maxFileSize) {
      await vscode.window.showErrorMessage(
        `ClipRecords: File size (${fileBuffer.byteLength} bytes) exceeds the maximum allowed size (${config.maxFileSize} bytes).`
      )
      return
    }

    statusBar.setText('pushing')

    const token = await getToken(context)
    if (!token) {
      statusBar.setText('error')
      await vscode.window.showErrorMessage(
        "Please configure your GitHub token first. Run 'ClipRecords: Configure'"
      )
      return
    }

    const device = getDevice()
    const filename = path.basename(uri.fsPath)
    const mimeType = guessMimeType(filename)
    const encoded = fileBuffer.toString('base64')
    const timestamp = new Date().toISOString()

    const client = new GitHubClient(token, config.repoUrl)

    // Ensure required label exists
    try {
      await client.ensureLabels()
    } catch (err) {
      console.error('ClipRecords: Failed to ensure labels:', err)
    }

    const today = new Date().toISOString().split('T')[0]
    const issue = await client.findOrCreateDailyIssue(today)

    const commentBody = encodeBody(encoded, {
      device,
      content_type: 'file',
      filename,
      content_size: fileBuffer.byteLength,
      mime_type: mimeType,
      timestamp,
    })

    await client.addComment(issue.number, commentBody)

    statusBar.setText('success', 'File pushed!')
    await vscode.window.showInformationMessage(
      `File "${filename}" pushed to #${issue.number} ([ClipRecords] ${today})`
    )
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
        `ClipRecords: Failed to push file: ${error.message}`
      )
    }
  }
}
