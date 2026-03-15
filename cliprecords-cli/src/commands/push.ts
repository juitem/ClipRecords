import { Command } from 'commander'
import chalk from 'chalk'
import ora from 'ora'
import * as fs from 'fs'
import * as path from 'path'
import * as readline from 'readline'
import { getConfig, parseRepoUrl } from '../config/index'
import { createClient } from '../github/index'
import { read as readClipboard } from '../clipboard/index'
import { encodeBody, ClipMeta, guessMimeType } from '../utils/issue'

async function confirm(message: string): Promise<boolean> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  return new Promise((resolve) => {
    rl.question(`${message} [y/N] `, (answer) => {
      rl.close()
      resolve(answer.toLowerCase() === 'y' || answer.toLowerCase() === 'yes')
    })
  })
}

export function registerPush(program: Command): void {
  program
    .command('push')
    .description("Push clipboard content as a comment on today's daily board issue")
    .option('-f, --file <path>', 'push a file instead of clipboard text')
    .option('-d, --device <name>', 'device name override')
    .option('--dry-run', 'Print content without actually pushing')
    .action(async (opts: { file?: string; device?: string; dryRun?: boolean }) => {
      const config = getConfig()

      // Validate repoUrl
      let owner: string
      let repo: string
      try {
        const parsed = parseRepoUrl(config.repoUrl)
        owner = parsed.owner
        repo = parsed.repo
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        console.error(chalk.red(`Error: Invalid repoUrl in config. ${message}`))
        console.error(chalk.yellow('Run: clipr config --set-repo-url <url>'))
        process.exit(1)
      }

      // Suppress unused variable warnings — owner/repo are validated above and
      // passed implicitly through config to the client.
      void owner
      void repo

      const device = opts.device ?? config.device

      // ── File mode ───────────────────────────────────────────────────────────
      if (opts.file) {
        const filePath = opts.file

        // 1. Check file exists
        if (!fs.existsSync(filePath)) {
          console.error(chalk.red(`Error: File not found: ${filePath}`))
          process.exit(1)
        }

        // 2. Check file size
        const stat = fs.statSync(filePath)
        if (stat.size > config.maxFileSize) {
          console.error(
            chalk.red(
              `Error: File size (${stat.size} bytes) exceeds maxFileSize (${config.maxFileSize} bytes).`
            )
          )
          process.exit(1)
        }

        // 3. Read and encode
        const fileBuffer = fs.readFileSync(filePath)
        const base64Content = fileBuffer.toString('base64')

        // 4. Filename and MIME
        const filename = path.basename(filePath)
        const mimeType = guessMimeType(filename)

        if (opts.dryRun) {
          console.log(chalk.cyan('--- Dry run: would push the following file ---'))
          console.log(`  File:      ${filename}`)
          console.log(`  Size:      ${stat.size} bytes`)
          console.log(`  MIME type: ${mimeType}`)
          console.log(chalk.cyan('--- End of dry run ---'))
          return
        }

        // ── Connect to GitHub ───────────────────────────────────────────────
        let client
        try {
          client = await createClient(config)
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err)
          console.error(chalk.red(`Error: ${message}`))
          process.exit(1)
        }

        const spinner = ora('Connecting to GitHub...').start()

        try {
          try {
            await client.ensureLabels()
          } catch {
            // Non-fatal
          }

          const date = new Date().toISOString().split('T')[0]
          spinner.text = `Finding daily board for ${date}...`
          const issue = await client.findOrCreateDailyIssue(date)

          const timestamp = new Date().toISOString()
          const meta: ClipMeta = {
            device,
            content_type: 'file',
            filename,
            content_size: stat.size,
            mime_type: mimeType,
            timestamp,
          }
          const commentBody = encodeBody(base64Content, meta)

          spinner.text = 'Pushing file to GitHub...'
          await client.addComment(issue.number, commentBody)

          spinner.succeed(
            chalk.green(`Pushed file to #${issue.number} ([ClipRecords] ${date})`)
          )
          console.log(chalk.cyan(`  Device:   ${device}`))
          console.log(chalk.cyan(`  File:     ${filename}`))
          console.log(chalk.cyan(`  Size:     ${stat.size} bytes`))
          console.log(chalk.cyan(`  MIME:     ${mimeType}`))
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err)
          spinner.fail(chalk.red(`Failed to push: ${message}`))
          process.exit(1)
        }

        return
      }

      // ── Text clipboard mode ─────────────────────────────────────────────────
      let clipContent: string
      try {
        const clip = await readClipboard()
        clipContent = clip.content
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        console.error(chalk.red(`Error reading clipboard: ${message}`))
        process.exit(1)
      }

      if (!clipContent.trim()) {
        console.warn(chalk.yellow('Warning: Clipboard is empty.'))
        const proceed = await confirm('Push empty content?')
        if (!proceed) {
          console.log('Aborted.')
          process.exit(0)
        }
      }

      if (opts.dryRun) {
        console.log(chalk.cyan('--- Dry run: would push the following content ---'))
        console.log(clipContent)
        console.log(chalk.cyan('--- End of content ---'))
        return
      }

      // ── Connect to GitHub ───────────────────────────────────────────────────
      let client
      try {
        client = await createClient(config)
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        console.error(chalk.red(`Error: ${message}`))
        process.exit(1)
      }

      const spinner = ora('Connecting to GitHub...').start()

      try {
        // Ensure the daily label exists (non-fatal if it fails)
        try {
          await client.ensureLabels()
        } catch {
          // Non-fatal
        }

        // Get (or create) today's daily board issue
        const date = new Date().toISOString().split('T')[0]
        spinner.text = `Finding daily board for ${date}...`
        const issue = await client.findOrCreateDailyIssue(date)

        // Build comment body
        const timestamp = new Date().toISOString()
        const meta: ClipMeta = {
          device,
          content_type: 'text',
          content_size: Buffer.byteLength(clipContent, 'utf-8'),
          mime_type: 'text/plain',
          timestamp,
        }
        const commentBody = encodeBody(clipContent, meta)

        // Post comment
        spinner.text = 'Pushing to GitHub...'
        await client.addComment(issue.number, commentBody)

        spinner.succeed(
          chalk.green(`Pushed to #${issue.number} ([ClipRecords] ${date})`)
        )
        console.log(chalk.cyan(`  Device: ${device}`))
        console.log(chalk.cyan(`  Size:   ${meta.content_size} bytes`))
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        spinner.fail(chalk.red(`Failed to push: ${message}`))
        process.exit(1)
      }
    })
}
