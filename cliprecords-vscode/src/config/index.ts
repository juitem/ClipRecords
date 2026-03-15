import * as vscode from 'vscode'
import * as os from 'os'

export interface ClipRecordsConfig {
  repoUrl: string
  device: string
  savePath: string
  maxFileSize: number
  maxRecords: number
}

export function getConfig(): ClipRecordsConfig {
  const config = vscode.workspace.getConfiguration('cliprecords')
  return {
    repoUrl: config.get<string>('repoUrl', ''),
    device: config.get<string>('device', ''),
    savePath: config.get<string>('savePath', ''),
    maxFileSize: config.get<number>('maxFileSize', 48000),
    maxRecords: config.get<number>('maxRecords', 20),
  }
}

export async function getToken(context: vscode.ExtensionContext): Promise<string | undefined> {
  return context.secrets.get('cliprecords.token')
}

export async function saveToken(context: vscode.ExtensionContext, token: string): Promise<void> {
  await context.secrets.store('cliprecords.token', token)
}

export async function isConfigured(context: vscode.ExtensionContext): Promise<boolean> {
  const token = await getToken(context)
  const config = getConfig()
  return !!(token && token.trim() !== '' && config.repoUrl && config.repoUrl.trim() !== '')
}

export function getDevice(): string {
  const config = getConfig()
  return config.device && config.device.trim() !== '' ? config.device : os.hostname()
}

export async function saveConfig(updates: Partial<ClipRecordsConfig>): Promise<void> {
  const config = vscode.workspace.getConfiguration('cliprecords')
  for (const [key, value] of Object.entries(updates)) {
    await config.update(key, value, vscode.ConfigurationTarget.Global)
  }
}
