import { existsSync, readFileSync } from 'node:fs'

// Resolve the upstream only from build/development settings, never from a request.
export function sessionEndpoint(override?: string, clientOverride?: string) {
  const config = 'public/cloud.json'
  const settings = existsSync(config) ? JSON.parse(readFileSync(config, 'utf8')) : {}
  const url = override || settings.sessionUrl
  const clientId = clientOverride || settings.clientId
  if (!url) return null
  if (!/^https:\/\/[a-z0-9]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com\/auth\/session$/.test(url) &&
      !/^http:\/\/127\.0\.0\.1:4566\/_aws\/execute-api\/[\w-]+\/\$default\/auth\/session$/.test(url)) {
    throw new Error('Unexpected session URL. Run npm run cloud:configure again.')
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(clientId || '')) throw new Error('Unexpected session client')
  return { url: new URL(url), cookie: 'gn-refresh-' + clientId + '=' }
}

if (import.meta.main) {
  const endpoint = sessionEndpoint()
  // Nginx treats $default as a variable. Encode the literal stage name.
  console.log(endpoint ? `
    set $session_cookie "";
    if ($http_cookie ~ "(?:^|; *)(${endpoint.cookie}[^;]+)") { set $session_cookie $1; }
    proxy_set_header Cookie $session_cookie;
    set $session_origin ${endpoint.url.origin.replace('127.0.0.1', 'floci')};
    proxy_pass $session_origin${endpoint.url.pathname.replace('$', '%24')};` : 'return 503;')
}
