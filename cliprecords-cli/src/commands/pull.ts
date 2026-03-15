import { Command } from 'commander'
import chalk from 'chalk'
import ora from 'ora'
import * as fs from 'fs'
import * as path from 'path'
import * as os from 'os'
import { getConfig, parseRepoUrl } from '../config/index'
import { createClient } from '../github/index'
import { write as writeClipboard } from '../clipboard/index'
import { decodeBody } from '../utils/issue'

function expandHome(filePath: string): string {
  if (filePath.startsWith('~/') || filePath === '~') {
    return path.join(os.homedir(), filePath.slice(2))
  }
  return filePath
}

export function registerPull(program: Command): void {
  program
    .command('pull')
    .description("Pull the latest clipboard record from today's daily board issue")
    .option('--date <YYYY-MM-DD>', "Pull from a specific date's board (default: today)")
    .option('--print', 'Print to stdout instead of writing to clipboard')
    .action(async (opts: { date?: string; print?: boolean }) => {
      const config = getConfig()

      // Validate repoUrl
      try {
        parseRepoUrl(config.repoUrl)
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        console.error(chalk.red(`Error: Invalid repoUrl in config. ${message}`))
        console.error(chalk.yellow('Run: clipr config --set-repo-url <url>'))
        process.exit(1)
      }

      // ── Connect to GitHub ─────────────────────────────────────────────────
      let client
      try {
        client = await createClient(config)
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        console.error(chalk.red(`Error: ${message}`))
        process.exit(1)
      }

      const date = opts.date ?? new Date().toISOString().split('T')[0]
      const spinner = ora(`Fetching records for ${date}...`).start()

      try {
        // Find (or create) the daily board — if freshly created there are no comments
        const issue = await client.findOrCreateDailyIssue(date)
        const comments = await client.listComments(issue.number)

        if (comments.length === 0) {
          spinner.info(chalk.yellow(`No records for ${date}.`))
          process.exit(0)
        }

        // Take the latest comment
        const latest = comments[comments.length - 1]
        const decoded = decodeBody(latest.body)

        if (!decoded) {
          spinner.fail(chalk.red('Could not parse the latest comment body.'))
          process.exit(1)
        }

        const { content, meta } = decoded
        spinner.stop()

        if (opts.print) {
          process.stdout.write(content)
          return
        }

        // ── File content_type ───────────────────────────────────────────────
        if (meta.content_type === 'file') {
          const filename = meta.filename ?? 'unknown_file'

          // Determine save directory
          let saveDir: string
          if (config.savePath) {
            saveDir = expandHome(config.savePath)
          } else {
            saveDir = process.cwd()
          }

          // Create directory if not exists
          if (!fs.existsSync(saveDir)) {
            fs.mkdirSync(saveDir, { recursive: true })
          }

          // Decode base64 and write file
          const buffer = Buffer.from(content.trim(), 'base64')
          const fullPath = path.join(saveDir, filename)
          fs.writeFileSync(fullPath, buffer)

          // Copy file path to clipboard
          await writeClipboard(fullPath)

          const time = new Date(meta.timestamp).toLocaleString()
          console.log(chalk.green(`Saved file: ${fullPath}`))
          console.log(chalk.cyan(`  From:     ${meta.device} @ ${time}`))
          console.log(chalk.cyan(`  Issue #${issue.number} | ${meta.content_size} bytes`))
          return
        }

        // ── Text content_type ───────────────────────────────────────────────
        await writeClipboard(content)
        const time = new Date(meta.timestamp).toLocaleString()
        console.log(chalk.green(`Pulled from ${meta.device} @ ${time}`))
        console.log(chalk.cyan(`  Issue #${issue.number} | ${meta.content_size} bytes`))

        // If savePath is configured, also save text to file
        if (config.savePath) {
          const saveDir = expandHome(config.savePath)
          if (!fs.existsSync(saveDir)) {
            fs.mkdirSync(saveDir, { recursive: true })
          }

          // Generate filename: YYYY-MM-DD_HH-MM-SS_{device}.txt
          const ts = new Date(meta.timestamp)
          const datePart = ts.toISOString().split('T')[0]
          const timePart = ts.toISOString().split('T')[1].slice(0, 8).replace(/:/g, '-')
          const safeDevice = meta.device.replace(/[^a-zA-Z0-9_-]/g, '_')
          const textFilename = `${datePart}_${timePart}_${safeDevice}.txt`
          const fullPath = path.join(saveDir, textFilename)

          fs.writeFileSync(fullPath, content, 'utf-8')
          console.log(chalk.cyan(`  Also saved to: ${fullPath}`))
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        spinner.fail(chalk.red(`Failed to pull: ${message}`))
        process.exit(1)
      }
    })
}
