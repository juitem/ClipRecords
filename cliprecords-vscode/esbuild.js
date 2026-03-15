const esbuild = require('esbuild')

const watch = process.argv.includes('--watch')

const buildOptions = {
  entryPoints: ['src/extension.ts'],
  bundle: true,
  platform: 'node',
  external: ['vscode'],
  outfile: 'dist/extension.js',
  format: 'cjs',
  sourcemap: true,
  minify: false,
}

if (watch) {
  esbuild.context(buildOptions).then(ctx => {
    ctx.watch()
    console.log('Watching for changes...')
  }).catch(err => {
    console.error(err)
    process.exit(1)
  })
} else {
  esbuild.build(buildOptions).then(() => {
    console.log('Build complete.')
  }).catch(err => {
    console.error(err)
    process.exit(1)
  })
}
