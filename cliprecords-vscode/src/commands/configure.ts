import * as vscode from 'vscode'
import * as os from 'os'
import { saveToken, saveConfig } from '../config'
import { parseRepoUrl } from '../utils/issue'

export async function configureCommand(context: vscode.ExtensionContext): Promise<void> {
  // Step 1: GitHub Token
  const token = await vscode.window.showInputBox({
    title: 'ClipRecords Configuration (1/4)',
    prompt: 'Enter GitHub Personal Access Token (needs "repo" or "public_repo" scope)',
    placeHolder: 'ghp_...',
    password: true,
    ignoreFocusOut: true,
    validateInput: (value) => {
      if (!value || value.trim() === '') {
        return 'Token is required'
      }
      return undefined
    },
  })

  if (token === undefined) {
    // User cancelled
    return
  }

  // Step 2: Repository URL
  const repoUrl = await vscode.window.showInputBox({
    title: 'ClipRecords Configuration (2/4)',
    prompt: 'GitHub Repository URL (e.g. https://github.com/juitem/ClipRecords)',
    placeHolder: 'https://github.com/owner/repo',
    ignoreFocusOut: true,
    validateInput: (value) => {
      if (!value || value.trim() === '') {
        return 'Repository URL is required'
      }
      try {
        parseRepoUrl(value.trim())
        return undefined
      } catch {
        return 'Invalid repository URL. Use https://github.com/owner/repo, git@github.com:owner/repo, or owner/repo'
      }
    },
  })

  if (repoUrl === undefined) {
    return
  }

  // Step 3: Device name
  const defaultDevice = os.hostname()
  const device = await vscode.window.showInputBox({
    title: 'ClipRecords Configuration (3/4)',
    prompt: 'Device name for identification',
    placeHolder: defaultDevice,
    value: defaultDevice,
    ignoreFocusOut: true,
  })

  if (device === undefined) {
    return
  }

  // Step 4: Save path (optional)
  const savePath = await vscode.window.showInputBox({
    title: 'ClipRecords Configuration (4/4)',
    prompt: 'Save path for pulled content (e.g. ~/Downloads/cliprecords) — leave empty to skip',
    placeHolder: '~/Downloads/cliprecords',
    ignoreFocusOut: true,
  })

  if (savePath === undefined) {
    return
  }

  // Save token to secrets (never to settings)
  await saveToken(context, token.trim())

  // Save other settings to workspace/global configuration
  await saveConfig({
    repoUrl: repoUrl.trim(),
    device: device.trim(),
    savePath: savePath.trim(),
  })

  await vscode.window.showInformationMessage('ClipRecords configured!')
}
