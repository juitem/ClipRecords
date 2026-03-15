import { Command } from 'commander'
import chalk from 'chalk'
import ora from 'ora'
import { getConfig } from '../config/index'
import { createClient } from '../github/index'
import { decodeBody, previewContent, ClipMeta } from '../utils/issue'

// ── Table helpers ─────────────────────────────────────────────────────────────

function padEnd(str: string, len: number): string {
  if (str.length >= len) return str.slice(0, len)
  return str + ' '.repeat(len - str.length)
}

interface ListRow {
  index: number
  device: string
  time: string
  preview: string
  meta: ClipMeta | null
}

function formatTable(rows: ListRow[], issueNumber: number, date: string): void {
  console.log(chalk.bold(`\nIssue #${issueNumber} — [ClipRecords] ${date}`))
  console.log(chalk.gray(`${rows.length} comment(s)\n`))

  const header = ['#', 'Device', 'Time', 'Preview']
  const colWidths = [4, 20, 22, 60]

  const separator = colWidths.map((w) => '-'.repeat(w)).join('-+-')
  const headerRow = header.map((h, i) => padEnd(h, colWidths[i])).join(' | ')

  console.log(chalk.bold(headerRow))
  console.log(separator)

  for (const row of rows) {
    const line = [
      padEnd(String(row.index), colWidths[0]),
      padEnd(row.device, colWidths[1]),
      padEnd(row.time, colWidths[2]),
      padEnd(row.preview, colWidths[3]),
    ].join(' | ')
    console.log(line)
  }
}

// ── Command registration ──────────────────────────────────────────────────────

export function registerList(program: Command): void {
  program
    .command('list')
    .description("List clipboard records (comments) from a daily board issue")
    .option('--date <YYYY-MM-DD>', "Show a specific date's board (default: today)")
    .option('--all', 'Show a summary of recent daily issues instead of comments')
    .option('--json', 'Output as JSON')
    .action(async (opts: { date?: string; all?: boolean; json?: boolean }) => {
      const config = getConfig()

      if (!config.owner) {
        console.error(chalk.red('Error: Repository owner not configured.'))
        console.error(chalk.yellow('Run: clipr config --set-owner <owner>'))
        process.exit(1)
      }

      let client
      try {
        client = await createClient(config)
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        console.error(chalk.red(`Error: ${message}`))
        process.exit(1)
      }

      // ── --all: summarise recent daily issues ───────────────────────────
      if (opts.all) {
        const spinner = ora('Fetching recent daily boards...').start()
        try {
          // Build a list of the last 7 days
          const days: string[] = []
          for (let i = 0; i < 7; i++) {
            const d = new Date()
            d.setDate(d.getDate() - i)
            days.push(d.toISOString().split('T')[0])
          }

          interface DaySummary {
            date: string
            issueNumber: number | null
            commentCount: number
          }

          const summaries: DaySummary[] = []

          for (const day of days) {
            try {
              const issue = await client.findOrCreateDailyIssue(day)
              const comments = await client.listComments(issue.number)
              summaries.push({ date: day, issueNumber: issue.number, commentCount: comments.length })
            } catch {
              summaries.push({ date: day, issueNumber: null, commentCount: 0 })
            }
          }

          spinner.stop()

          if (opts.json) {
            console.log(JSON.stringify(summaries, null, 2))
            return
          }

          console.log(chalk.bold('\nRecent Daily Boards\n'))
          const header = ['Date', 'Issue #', 'Records']
          const colWidths = [12, 10, 10]
          const separator = colWidths.map((w) => '-'.repeat(w)).join('-+-')
          console.log(chalk.bold(header.map((h, i) => padEnd(h, colWidths[i])).join(' | ')))
          console.log(separator)
          for (const s of summaries) {
            const line = [
              padEnd(s.date, colWidths[0]),
              padEnd(s.issueNumber != null ? `#${s.issueNumber}` : '—', colWidths[1]),
              padEnd(String(s.commentCount), colWidths[2]),
            ].join(' | ')
            console.log(line)
          }
          return
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err)
          spinner.fail(chalk.red(`Failed to fetch daily boards: ${message}`))
          process.exit(1)
        }
      }

      // ── Default: list comments for a specific date ─────────────────────
      const date = opts.date ?? new Date().toISOString().split('T')[0]
      const spinner = ora(`Fetching records for ${date}...`).start()

      try {
        const issue = await client.findOrCreateDailyIssue(date)
        const comments = await client.listComments(issue.number)

        spinner.stop()

        if (comments.length === 0) {
          console.log(chalk.yellow(`No records for ${date}.`))
          return
        }

        if (opts.json) {
          const output = comments.map((c, i) => {
            const decoded = decodeBody(c.body)
            return {
              index: i + 1,
              commentId: c.id,
              createdAt: c.createdAt,
              device: decoded?.meta.device ?? 'unknown',
              meta: decoded?.meta ?? null,
              content: decoded?.content ?? null,
            }
          })
          console.log(JSON.stringify(output, null, 2))
          return
        }

        const rows: ListRow[] = comments.map((c, i) => {
          const decoded = decodeBody(c.body)
          const device = decoded?.meta.device ?? 'unknown'
          const time = new Date(
            decoded?.meta.timestamp ?? c.createdAt
          ).toLocaleString()
          const preview = decoded
            ? previewContent(decoded.content, 60)
            : previewContent(c.body, 60)

          return {
            index: i + 1,
            device,
            time,
            preview,
            meta: decoded?.meta ?? null,
          }
        })

        formatTable(rows, issue.number, date)
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        spinner.fail(chalk.red(`Failed to list records: ${message}`))
        process.exit(1)
      }
    })
}
