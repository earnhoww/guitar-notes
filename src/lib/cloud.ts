import type { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider'
import { NOTEBOOK_VERSION, readNotebook, type Notebook } from './notebook.ts'
import { consumeGoogleCode } from './google-auth.ts'

export type CloudConfig = { notebookUrl: string; clientId: string; region: string; local?: boolean; oauthOrigin?: string | null }
export type CloudCopy = { notebook: Notebook; etag: string | null }

export function parseCloudConfig(config: CloudConfig): CloudConfig | null {
  const { region, clientId, notebookUrl, oauthOrigin } = config
  if (!clientId || !/^[a-z]{2}(-[a-z]+)+-\d+$/.test(region)) return null
  const api = new URL(notebookUrl)
  if (api.origin === 'http://127.0.0.1:4566') {
    if (oauthOrigin && oauthOrigin !== api.origin) return null
    return { region, clientId, notebookUrl, oauthOrigin, local: true }
  }
  if (api.protocol !== 'https:' || !api.hostname.endsWith('.execute-api.' + region + '.amazonaws.com')) return null
  if (oauthOrigin) {
    const oauth = new URL(oauthOrigin)
    if (oauth.protocol !== 'https:' || !oauth.hostname.endsWith('.auth.' + region + '.amazoncognito.com')) return null
  }
  return { region, clientId, notebookUrl, oauthOrigin }
}

export async function loadCloudConfig(): Promise<CloudConfig | null> {
  const { VITE_NOTEBOOK_URL, VITE_COGNITO_CLIENT_ID, VITE_AWS_REGION, VITE_OAUTH_ORIGIN } = import.meta.env
  try {
    if (VITE_NOTEBOOK_URL && VITE_COGNITO_CLIENT_ID) {
      return parseCloudConfig({
        notebookUrl: VITE_NOTEBOOK_URL, clientId: VITE_COGNITO_CLIENT_ID,
        region: VITE_AWS_REGION || 'us-east-1', oauthOrigin: VITE_OAUTH_ORIGIN,
      })
    }
    const response = await fetch('/cloud.json', { cache: 'no-store' })
    const config = response.ok ? parseCloudConfig(await response.json()) : null
    if (config?.local && !['localhost', '127.0.0.1'].includes(location.hostname)) return null
    return config
  } catch {
    // Browser-only installations can run without a cloud configuration.
    return null
  }
}

export class SessionExpired extends Error {}
export class SaveConflict extends Error {}

type Login = { username: string; sub: string; google: boolean }
type SessionResult = { accessToken: string; expiresIn: number; username: string; google: boolean }

export class Cloud {
  readonly config: CloudConfig
  private client?: CognitoIdentityProviderClient
  readonly sessionKey: string

  constructor(config: CloudConfig) {
    this.config = config
    this.sessionKey = 'guitar-notes:session:' + config.clientId
  }

  // Load the SDK only when the user needs an account operation.
  async auth() {
    const { CognitoIdentityProviderClient, SignUpCommand, ConfirmSignUpCommand } =
      await import('@aws-sdk/client-cognito-identity-provider')
    this.client ??= new CognitoIdentityProviderClient({
      region: this.config.region,
      endpoint: this.config.local ? new URL('/cognito', location.origin).href : undefined,
      maxAttempts: 1,
    })
    return { client: this.client, SignUpCommand, ConfirmSignUpCommand }
  }

  async sessionRequest(action: string, fields: object = {}): Promise<SessionResult> {
    const response = await fetch('/auth/session', {
      method: 'POST', credentials: 'same-origin', cache: 'no-store', redirect: 'error',
      headers: { 'Content-Type': 'application/json', 'X-Notebook-Session': '1' },
      body: JSON.stringify({ action, clientId: this.config.clientId, ...fields }),
      signal: AbortSignal.timeout(15_000),
    })
    if (response.status === 404 || response.status === 405) {
      throw Object.assign(new Error('Session endpoint missing.'), { name: 'SessionEndpointMissing' })
    }
    const result = await response.json()
    if (response.status === 401 && action === 'refresh') throw new SessionExpired()
    if (!response.ok) throw Object.assign(new Error('Session request failed.'), { name: result.name ?? 'Error' })
    return result
  }

  async restore() {
    try {
      // Remove credentials left by older versions of the app.
      sessionStorage.removeItem(this.sessionKey)
    } catch { /* Storage can be disabled. */ }
    try {
      return new Session(this, await this.sessionRequest('refresh'))
    } catch (error) {
      if (error instanceof SessionExpired) return null
      throw error
    }
  }

  async register(Username: string, Password: string) {
    const { client, SignUpCommand } = await this.auth()
    const result = await client.send(new SignUpCommand({ ClientId: this.config.clientId, Username, Password }))
    return result.UserConfirmed
  }

  async confirm(Username: string, ConfirmationCode: string) {
    const { client, ConfirmSignUpCommand } = await this.auth()
    await client.send(new ConfirmSignUpCommand({ ClientId: this.config.clientId, Username, ConfirmationCode }))
  }

  async signIn(username: string, password: string, expectedSub?: string) {
    return new Session(this, await this.sessionRequest('login', { username, password, expectedSub }))
  }

  async finishGoogle(params: URLSearchParams) {
    if (!this.config.oauthOrigin) throw new Error('Google sign-in is disabled.')
    const { grant, expectedSub } = consumeGoogleCode(this.config.clientId, params)
    return new Session(this, await this.sessionRequest('google', {
      code: grant.code, verifier: grant.code_verifier, expectedSub,
    }))
  }
}

function claimsOf(token: string) {
  const payload = atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(payload, c => c.charCodeAt(0))))
}

// Only used to isolate drafts. API Gateway verifies the token and Lambda chooses the S3 key.
function subject(token: string): string {
  const claims = claimsOf(token)
  if (!claims.sub || claims.token_use !== 'access') throw new SessionExpired()
  return claims.sub
}

export class Session {
  readonly cloud: Cloud
  readonly login: Login
  readonly draftKey: string
  private accessToken?: string
  private expires = 0
  private renewing?: Promise<void>
  private closed = false

  constructor(cloud: Cloud, result: SessionResult) {
    this.cloud = cloud
    this.login = { sub: subject(result.accessToken), username: result.username, google: result.google }
    this.draftKey = cloud.sessionKey + ':draft:' + this.login.sub
    this.setTokens(result)
  }

  private setTokens(result: SessionResult) {
    if (this.closed || subject(result.accessToken) !== this.login.sub) throw new SessionExpired()
    this.accessToken = result.accessToken
    this.expires = Date.now() + (result.expiresIn ?? 3600) * 1000
  }

  async signOut() {
    await this.cloud.sessionRequest('logout')
    this.closed = true
    this.accessToken = undefined
  }

  private async refresh() {
    try {
      this.setTokens(await this.cloud.sessionRequest('refresh', { expectedSub: this.login.sub }))
    } finally {
      this.renewing = undefined
    }
  }

  private async request(init: RequestInit, retry = true): Promise<Response> {
    if (this.closed) throw new SessionExpired()
    if (!this.accessToken || Date.now() + 30_000 >= this.expires) await (this.renewing ??= this.refresh())
    const headers = new Headers(init.headers)
    headers.set('Authorization', 'Bearer ' + this.accessToken)
    const response = await fetch(this.cloud.config.notebookUrl, {
      ...init, headers, cache: 'no-store', signal: AbortSignal.timeout(20_000),
    })
    if (response.status !== 401) return response
    if (!retry) throw new SessionExpired()
    this.accessToken = undefined
    return this.request(init, false)
  }

  async load(): Promise<CloudCopy> {
    const response = await this.request({ method: 'GET' })
    if (response.status === 404 && (await response.json()).message === 'No notebook has been saved yet.') {
      return { notebook: { version: NOTEBOOK_VERSION, ideas: [] }, etag: null }
    }
    const etag = response.headers.get('etag')
    if (!response.ok || !etag) throw new Error('Could not load the cloud notebook.')
    const notebook = readNotebook(await response.text())
    if (new Set(notebook.ideas.map(idea => idea.id)).size !== notebook.ideas.length) throw new Error('Duplicate ideas.')
    return { notebook, etag }
  }

  async save({ notebook, etag }: CloudCopy): Promise<string> {
    const headers = new Headers({ 'Content-Type': 'application/json' })
    if (etag === null) headers.set('If-None-Match', '*')
    else headers.set('If-Match', etag)
    const response = await this.request({ method: 'PUT', headers, body: JSON.stringify(notebook) })
    if ([409, 412].includes(response.status)) throw new SaveConflict()
    const next = response.headers.get('etag')
    if (!response.ok || !next) throw new Error('Cloud save failed.')
    return next
  }
}
