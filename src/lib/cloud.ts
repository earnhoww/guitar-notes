import type { AuthenticationResultType, CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider'
import { NOTEBOOK_VERSION, readNotebook, type Notebook } from './notebook.ts'
import { consumeGoogleCode, oauthTokens } from './google-auth.ts'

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

type Login = { username: string; sub: string; refreshToken: string; google?: boolean }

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
    const { CognitoIdentityProviderClient, SignUpCommand, ConfirmSignUpCommand, InitiateAuthCommand, RevokeTokenCommand } =
      await import('@aws-sdk/client-cognito-identity-provider')
    this.client ??= new CognitoIdentityProviderClient({
      region: this.config.region,
      endpoint: this.config.local ? new URL('/cognito', location.origin).href : undefined,
      maxAttempts: 1,
    })
    return { client: this.client, SignUpCommand, ConfirmSignUpCommand, InitiateAuthCommand, RevokeTokenCommand }
  }

  restore() {
    try {
      const login = JSON.parse(sessionStorage.getItem(this.sessionKey) ?? 'null')
      if (login?.username && login.sub && login.refreshToken) return new Session(this, login)
    } catch {
      // Browsers that block storage can still sign in for the current page.
    }
    return null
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

  async signIn(username: string, password: string) {
    const { client, InitiateAuthCommand } = await this.auth()
    const { AuthenticationResult: result } = await client.send(new InitiateAuthCommand({
      AuthFlow: 'USER_PASSWORD_AUTH', ClientId: this.config.clientId,
      AuthParameters: { USERNAME: username, PASSWORD: password },
    }))
    if (!result?.AccessToken || !result.RefreshToken) throw new Error('Sign-in did not complete.')
    const login = { username, sub: subject(result.AccessToken), refreshToken: result.RefreshToken }
    return new Session(this, login, result)
  }

  async finishGoogle(params: URLSearchParams) {
    if (!this.config.oauthOrigin) throw new Error('Google sign-in is disabled.')
    const { grant, expectedSub } = consumeGoogleCode(this.config.clientId, params)
    const result = await oauthTokens(this.config, grant)
    const sub = subject(result.AccessToken)
    if (!result.RefreshToken || (expectedSub && sub !== expectedSub)) throw new SessionExpired()
    // Email is a display label only. Notebook ownership always comes from the access token.
    const email = result.IdToken && claimsOf(result.IdToken).email
    const username = typeof email === 'string' && email ? email : 'Google account'
    return new Session(this, { username, sub, refreshToken: result.RefreshToken, google: true }, result)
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

  constructor(cloud: Cloud, login: Login, result?: AuthenticationResultType) {
    this.cloud = cloud
    this.login = login
    this.draftKey = cloud.sessionKey + ':draft:' + login.sub
    if (result) this.setTokens(result)
  }

  private setTokens(result?: AuthenticationResultType) {
    if (this.closed || !result?.AccessToken || subject(result.AccessToken) !== this.login.sub) throw new SessionExpired()
    this.accessToken = result.AccessToken
    this.expires = Date.now() + (result.ExpiresIn ?? 3600) * 1000
    if (result.RefreshToken) this.login.refreshToken = result.RefreshToken
    try {
      sessionStorage.setItem(this.cloud.sessionKey, JSON.stringify(this.login))
    } catch {
      // Session remains in memory.
    }
  }

  signOut() {
    this.closed = true
    try {
      sessionStorage.removeItem(this.cloud.sessionKey)
    } catch {
      // Storage is unavailable.
    }
    void this.cloud.auth().then(({ client, RevokeTokenCommand }) => client.send(new RevokeTokenCommand({
      ClientId: this.cloud.config.clientId, Token: this.login.refreshToken,
    }))).catch(() => { /* Local sign-out works offline. */ })
  }

  private async refresh() {
    try {
      if (this.login.google) {
        this.setTokens(await oauthTokens(this.cloud.config, {
          grant_type: 'refresh_token', refresh_token: this.login.refreshToken,
        }))
        return
      }
      const { client, InitiateAuthCommand } = await this.cloud.auth()
      const response = await client.send(new InitiateAuthCommand({
        ClientId: this.cloud.config.clientId, AuthFlow: 'REFRESH_TOKEN_AUTH',
        AuthParameters: { REFRESH_TOKEN: this.login.refreshToken },
      }))
      this.setTokens(response.AuthenticationResult)
    } catch (error) {
      if (error instanceof Error && ['NotAuthorizedException', 'UserNotFoundException'].includes(error.name)) {
        throw new SessionExpired()
      }
      throw error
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
