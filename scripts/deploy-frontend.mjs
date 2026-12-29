import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const args = process.argv.slice(2)
if (args.length && (args.length !== 1 || args[0] !== '--dry-run')) {
  throw new Error('Usage: npm run deploy:frontend [-- --dry-run]')
}
const dryRun = args.includes('--dry-run')
const outputs = JSON.parse(execFileSync('terraform', [
  '-chdir=infrastructure/environments/aws', 'output', '-json',
], { encoding: 'utf8' }))
const config = outputs.cloud_config.value
const bucket = outputs.frontend_bucket?.value
const url = outputs.frontend_url?.value
if (!dryRun && (!/^guitar-notes-web-[a-z0-9-]+$/.test(bucket) ||
    bucket === outputs.notebook_bucket.value || !outputs.frontend_origins.value.includes(url))) {
  throw new Error('Apply the AWS frontend infrastructure before publishing.')
}

// Always load dist/cloud.json at runtime, even with local Vite overrides.
execFileSync(process.execPath, [process.env.npm_execpath, 'run', 'build'], {
  stdio: 'inherit',
  env: { ...process.env, VITE_NOTEBOOK_URL: '', VITE_COGNITO_CLIENT_ID: '' },
})
writeFileSync('dist/cloud.json', JSON.stringify(config, null, 2) + '\n')

function upload(path, ...options) {
  if (dryRun) {
    console.log('Would upload', path)
    return
  }
  execFileSync('aws', ['s3', 'cp', 'dist/' + path, 's3://' + bucket + '/' + path,
    '--region', config.region, '--no-follow-symlinks', '--no-progress', ...options], { stdio: 'inherit' })
}

// Publish the entry point last. Keep previous hashes for open tabs and lazy imports.
upload('assets/', '--recursive', '--cache-control', 'public,max-age=31536000,immutable')
upload('licenses/', '--recursive', '--cache-control', 'no-cache')
upload('cloud.json', '--cache-control', 'no-store')
upload('index.html', '--cache-control', 'no-cache')
if (!dryRun) console.log('Published', url)
