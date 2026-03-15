#!/usr/bin/env node

import { Command } from 'commander'
import { registerPush } from './commands/push'
import { registerPull } from './commands/pull'
import { registerList } from './commands/list'
import { registerConfig } from './commands/config'

// eslint-disable-next-line @typescript-eslint/no-var-requires
const pkg = require('../package.json') as { version: string }

const program = new Command()

program
  .name('clipr')
  .description('ClipRecords CLI — GitHub Issues as clipboard storage')
  .version(pkg.version, '-v, --version', 'Output the current version')

registerPush(program)
registerPull(program)
registerList(program)
registerConfig(program)

// Global error handler
process.on('uncaughtException', (err) => {
  console.error(`\nUnexpected error: ${err.message}`)
  process.exit(1)
})

process.on('unhandledRejection', (reason) => {
  const message = reason instanceof Error ? reason.message : String(reason)
  console.error(`\nUnexpected error: ${message}`)
  process.exit(1)
})

program.parseAsync(process.argv).catch((err: Error) => {
  console.error(`\nError: ${err.message}`)
  process.exit(1)
})
