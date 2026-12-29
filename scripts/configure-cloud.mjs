import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const target = process.argv[2]
if (!['local', 'aws'].includes(target)) throw new Error('Usage: npm run cloud:configure -- local|aws')

// Export only the public browser settings.
const config = execFileSync('terraform', ['-chdir=infrastructure/environments/' + target, 'output', '-json', 'cloud_config'], { encoding: 'utf8' })
writeFileSync('public/cloud.json', JSON.stringify(JSON.parse(config), null, 2) + '\n')
console.log('Configured the frontend for ' + target + '.')
