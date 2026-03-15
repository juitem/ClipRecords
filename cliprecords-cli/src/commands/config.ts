import { Command } from 'commander'
import chalk from 'chalk'
import * as readline from 'readline'
import { getConfig, saveConfig, getConfigFilePath } from '../config/index'

// ── Prompt helpers ────────────────────────────────────────────────────────────

async function promptHidden(message: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: true,
  })

  return new Promise((resolve) => {
    process.stdout.write(message)

    if (process.stdin.isTTY) {
      process.stdin.setRawMode(true)
    }

    let input = ''
    process.stdin.resume()
    process.stdin.setEncoding('utf-8')

    const onData = (char: string) => {
      if (char === '\r' || char === '\n') {
        if (process.stdin.isTTY) process.stdin.setRawMode(false)
        process.stdin.pause()
        process.stdin.removeListener('data', onData)
        process.stdout.write('\n')
        rl.close()
        resolve(input)
      } else if (char === '\u0003') {
        // Ctrl+C
        if (process.stdin.isTTY) process.stdin.setRawMode(false)
        process.stdin.pause()
        process.stdin.removeListener('data', onData)
        process.stdout.write('\n')
        rl.close()
        process.exit(1)
      } else if (char === '\u007f' || char === '\b') {
        // Backspace
        if (input.length > 0) {
          input = input.slice(0, -1)
        }
      } else {
        input += char
      }
    }

    process.stdin.on('data', onData)
  })
}

function maskToken(token: string): string {
  if (!token) return '(not set)'
  if (token.length <= 8) return '***'
  return token.slice(0, 4) + '***' + token.slice(-4)
}

// ── Command registration ──────────────────────────────────────────────────────

export function registerConfig(program: Command): void {
  program
    .command('config')
    .description('Manage cliprecords configuration')
    .option('--set-token', 'Set GitHub Personal Access Token')
    .option('--set-device <name>', 'Set device name')
    .option('--set-repo-url <url>', 'Set repository URL (e.g. https://github.com/owner/repo)')
    .option('--set-save-path <path>', 'Set save path for pulled content (e.g. ~/Downloads/cliprecords)')
    .option('--use-gh', 'Use gh CLI for GitHub operations')
    .option('--use-api', 'Use REST API for GitHub operations')
    .option('--show', 'Show current configuration')
    .action(
      async (opts: {
        setToken?: boolean
        setDevice?: string
        setRepoUrl?: string
        setSavePath?: string
        useGh?: boolean
        useApi?: boolean
        show?: boolean
      }) => {
        const hasAction =
          opts.setToken ||
          opts.setDevice !== undefined ||
          opts.setRepoUrl !== undefined ||
          opts.setSavePath !== undefined ||
          opts.useGh ||
          opts.useApi ||
          opts.show

        if (!hasAction) {
          opts.show = true
        }

        if (opts.setToken) {
          const token = await promptHidden('Enter GitHub Personal Access Token: ')
          if (!token) {
            console.error(chalk.red('Error: Token cannot be empty.'))
            process.exit(1)
          }
          const result = saveConfig({ token })
          if (!result.ok) {
            console.error(chalk.red(`Error: ${result.error}`))
            process.exit(1)
          }
          console.log(chalk.green('Token saved successfully.'))
        }

        if (opts.setDevice !== undefined) {
          if (!opts.setDevice) {
            console.error(chalk.red('Error: Device name cannot be empty.'))
            process.exit(1)
          }
          const result = saveConfig({ device: opts.setDevice })
          if (!result.ok) {
            console.error(chalk.red(`Error: ${result.error}`))
            process.exit(1)
          }
          console.log(chalk.green(`Device set to: ${opts.setDevice}`))
        }

        if (opts.setRepoUrl !== undefined) {
          if (!opts.setRepoUrl) {
            console.error(chalk.red('Error: Repo URL cannot be empty.'))
            process.exit(1)
          }
          const result = saveConfig({ repoUrl: opts.setRepoUrl })
          if (!result.ok) {
            console.error(chalk.red(`Error: ${result.error}`))
            process.exit(1)
          }
          console.log(chalk.green(`Repo URL set to: ${opts.setRepoUrl}`))
        }

        if (opts.setSavePath !== undefined) {
          // Allow empty string to disable save path
          const result = saveConfig({ savePath: opts.setSavePath })
          if (!result.ok) {
            console.error(chalk.red(`Error: ${result.error}`))
            process.exit(1)
          }
          if (opts.setSavePath) {
            console.log(chalk.green(`Save path set to: ${opts.setSavePath}`))
          } else {
            console.log(chalk.green('Save path cleared (disabled).'))
          }
        }

        if (opts.useGh && opts.useApi) {
          console.error(chalk.red('Error: Cannot use both --use-gh and --use-api.'))
          process.exit(1)
        }

        if (opts.useGh) {
          const result = saveConfig({ useGhCli: true })
          if (!result.ok) {
            console.error(chalk.red(`Error: ${result.error}`))
            process.exit(1)
          }
          console.log(chalk.green('Switched to gh CLI mode.'))
        }

        if (opts.useApi) {
          const result = saveConfig({ useGhCli: false })
          if (!result.ok) {
            console.error(chalk.red(`Error: ${result.error}`))
            process.exit(1)
          }
          console.log(chalk.green('Switched to REST API mode.'))
        }

        if (opts.show) {
          const config = getConfig()
          console.log(chalk.bold('\nCurrent Configuration:'))
          console.log(chalk.gray(`  Config file:  ${getConfigFilePath()}`))
          console.log('')
          console.log(`  token:        ${chalk.cyan(maskToken(config.token))}`)
          console.log(`  repoUrl:      ${chalk.cyan(config.repoUrl || '(not set)')}`)
          console.log(`  device:       ${chalk.cyan(config.device)}`)
          console.log(`  useGhCli:     ${chalk.cyan(String(config.useGhCli))}`)
          console.log(`  savePath:     ${chalk.cyan(config.savePath || '(not set)')}`)
          console.log(`  maxFileSize:  ${chalk.cyan(String(config.maxFileSize))} bytes`)
          console.log('')
        }
      }
    )
}
