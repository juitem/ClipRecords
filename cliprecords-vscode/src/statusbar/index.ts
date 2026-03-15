import * as vscode from 'vscode'

type StatusState = 'idle' | 'pushing' | 'pulling' | 'success' | 'error'

export class StatusBarManager {
  private item: vscode.StatusBarItem
  private resetTimer: NodeJS.Timeout | undefined

  constructor(context: vscode.ExtensionContext) {
    this.item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100)
    this.item.command = 'cliprecords.list'
    this.item.tooltip = 'ClipRecords — Click to list records'
    this.setText('idle')
    this.item.show()
    context.subscriptions.push(this.item)
  }

  setText(state: StatusState, message?: string): void {
    // Clear any pending reset
    if (this.resetTimer) {
      clearTimeout(this.resetTimer)
      this.resetTimer = undefined
    }

    switch (state) {
      case 'idle':
        this.item.text = '$(clippy) ClipRecords'
        this.item.backgroundColor = undefined
        break

      case 'pushing':
        this.item.text = '$(sync~spin) Pushing...'
        this.item.backgroundColor = undefined
        break

      case 'pulling':
        this.item.text = '$(sync~spin) Pulling...'
        this.item.backgroundColor = undefined
        break

      case 'success':
        this.item.text = `$(check) ${message ?? 'Done'}`
        this.item.backgroundColor = undefined
        this.resetTimer = setTimeout(() => {
          this.setText('idle')
        }, 3000)
        break

      case 'error':
        this.item.text = '$(error) Error'
        this.item.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground')
        this.resetTimer = setTimeout(() => {
          this.setText('idle')
        }, 5000)
        break
    }
  }

  dispose(): void {
    if (this.resetTimer) {
      clearTimeout(this.resetTimer)
    }
    this.item.dispose()
  }
}
