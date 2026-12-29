import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Floci shares a port with the rest of AWS. Forward only public sign-in operations.
const cognito = {
  target: 'http://127.0.0.1:4566',
  changeOrigin: true,
  rewrite: () => '/',
  bypass(req: import('node:http').IncomingMessage) {
    const target = req.headers['x-amz-target']
    if (req.method !== 'POST' || typeof target !== 'string' ||
      !/^AWSCognitoIdentityProviderService\.(SignUp|ConfirmSignUp|InitiateAuth|RevokeToken)$/.test(target)) return false
  },
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/infrastructure/**', '**/.preview/**', '**/data/**'] },
    proxy: {
      '^/cognito/?$': cognito,
      '^/cognito-idp/oauth2/token$': {
        target: cognito.target,
        changeOrigin: true,
        bypass(req) {
          if (req.method !== 'POST' || req.headers['x-amz-target']) return false
        },
      },
    },
  },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
})
