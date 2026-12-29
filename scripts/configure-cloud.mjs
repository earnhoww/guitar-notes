import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

// Only public identifiers and feature flags belong in the browser.
function output(name) {
  return execFileSync('terraform', ['-chdir=infrastructure', 'output', '-raw', name], { encoding: 'utf8' }).trim()
}

const notebookUrl = output('notebook_url')
const clientId = output('user_pool_client_id')
const googleEnabled = output('google_enabled') === 'true'
if (new URL(notebookUrl).origin !== 'http://127.0.0.1:4566' || !clientId) {
  throw new Error('Expected the local Floci HTTP API and Cognito client.')
}
writeFileSync('public/cloud.json', JSON.stringify({ notebookUrl, clientId, googleEnabled }, null, 2) + '\n')
console.log('Configured the frontend for the current Floci deployment.')
