import * as vscode from 'vscode'
import { StatusBarManager } from './statusbar'
import { pushCommand, pushFileCommand } from './commands/push'
import { pullCommand } from './commands/pull'
import { listCommand } from './commands/list'
import { configureCommand } from './commands/configure'

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const statusBar = new StatusBarManager(context)

  const commands: vscode.Disposable[] = [
    vscode.commands.registerCommand('cliprecords.push', () =>
      pushCommand(context, statusBar)
    ),
    vscode.commands.registerCommand('cliprecords.pull', () =>
      pullCommand(context, statusBar)
    ),
    vscode.commands.registerCommand('cliprecords.list', () =>
      listCommand(context)
    ),
    vscode.commands.registerCommand('cliprecords.configure', () =>
      configureCommand(context)
    ),
    vscode.commands.registerCommand('cliprecords.pushFile', () =>
      pushFileCommand(context, statusBar)
    ),
  ]

  context.subscriptions.push(...commands)
}

export function deactivate(): void {}
