import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { sessionEndpoint } from './scripts/session-proxy.ts'

// Floci shares a port with the rest of AWS. Forward only public sign-in operations.
const cognito = {
  target: 'http://127.0.0.1:4566',
  changeOrigin: true,
  rewrite: () => '/',
  bypass(req: import('node:http').IncomingMessage) {
    const target = req.headers['x-amz-target']
    if (req.method !== 'POST' || typeof target !== 'string' ||
      !/^AWSCognitoIdentityProviderService\.(SignUp|ConfirmSignUp)$/.test(target)) return false
  },
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd())
  const endpoint = sessionEndpoint(env.VITE_SESSION_URL, env.VITE_COGNITO_CLIENT_ID)
  return {
    plugins: [react(), tailwindcss()],
    server: {
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/infrastructure/**', '**/.preview/**', '**/data/**'] },
      proxy: {
        '^/cognito/?$': cognito,
        ...(endpoint ? {
          '^/auth/session$': {
            target: endpoint.url.origin,
            changeOrigin: true,
            rewrite: () => endpoint.url.pathname,
            bypass(req: import('node:http').IncomingMessage) {
              if (req.method !== 'POST' || req.headers['x-amz-target']) return false
              if (req.headers.cookie) {
                req.headers.cookie = req.headers.cookie.split(/;\s*/).filter(item => item.startsWith(endpoint.cookie)).join('; ')
              }
            },
          },
        } : {}),
      },
    },
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  }
})
