import {
  CognitoIdentityProviderClient, InitiateAuthCommand, RevokeTokenCommand,
  type AuthenticationResultType,
} from '@aws-sdk/client-cognito-identity-provider'

export type SessionEvent = {
  headers?: Record<string, string | undefined>
  cookies?: string[]
  body?: string
  isBase64Encoded?: boolean
}

const cognito = new CognitoIdentityProviderClient({ endpoint: process.env.SESSION_FLOCI, maxAttempts: 1 })
const lifetime = 30 * 24 * 60 * 60

function reply(statusCode: number, data: object, cookie?: string) {
  const headers: Record<string, string> = { 'cache-control': 'no-store', 'content-type': 'application/json' }
  return { statusCode, headers, body: JSON.stringify(data), ...(cookie ? { cookies: [cookie] } : {}) }
}

async function oauth(clientId: string, grant: Record<string, string>): Promise<AuthenticationResultType> {
  const endpoint = process.env.SESSION_OAUTH_URL
  if (!endpoint) throw new Error('Google sign-in disabled')
  const result = await fetch(endpoint, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(7000),
    body: new URLSearchParams({ client_id: clientId, ...grant }),
  })
  const data = await result.json()
  if (!result.ok) {
    if (data.error === 'invalid_grant') throw Object.assign(new Error(), { name: 'NotAuthorizedException' })
    throw new Error('OAuth unavailable')
  }
  return { AccessToken: data.access_token, IdToken: data.id_token, ExpiresIn: data.expires_in, RefreshToken: data.refresh_token }
}

// Only read display and account-switch information from Cognito's own response.
// API Gateway independently verifies the access token for every notebook request.
function claims(token: string) {
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString())
}

export async function handleSession(event: SessionEvent) {
  const origin = event.headers?.origin
  const clientId = process.env.SESSION_CLIENT_ID
  if (!clientId || !origin || !JSON.parse(process.env.SESSION_ORIGINS || '[]').includes(origin) ||
      event.headers?.['x-notebook-session'] !== '1' || event.headers?.['content-type'] !== 'application/json') {
    return reply(403, {})
  }

  let input
  try {
    if (!event.body || event.body.length > 16384) return reply(400, {})
    input = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body)
    if (input?.clientId !== clientId) return reply(400, {})
  } catch {
    return reply(400, {})
  }

  const name = 'gn-refresh-' + clientId
  const attributes = '; HttpOnly; SameSite=Lax; Path=/auth' + (process.env.SESSION_FLOCI ? '' : '; Secure')
  const clear = name + '=; Max-Age=0' + attributes
  const cookies = event.cookies ?? [event.headers?.cookie ?? '']
  const stored = cookies.join(';').split(/[;,]\s*/).find(value => value.startsWith(name + '='))?.slice(name.length + 1)
  const token = stored?.slice(2)
  const refresh = input.action === 'refresh'
  const google = refresh ? stored?.startsWith('g.') : input.action === 'google'
  const options = { abortSignal: AbortSignal.timeout(7000) }

  if (input.action === 'logout') {
    if (token) {
      try {
        await cognito.send(new RevokeTokenCommand({ ClientId: clientId, Token: token }), options)
      } catch {
        // Always remove the browser cookie even when Cognito is unreachable.
      }
    }
    return reply(200, {}, clear)
  }

  try {
    let result: AuthenticationResultType | undefined
    if (refresh) {
      if (!token) return reply(401, {})
      result = google ? await oauth(clientId, { grant_type: 'refresh_token', refresh_token: token }) :
        (await cognito.send(new InitiateAuthCommand({
          AuthFlow: 'REFRESH_TOKEN_AUTH', ClientId: clientId, AuthParameters: { REFRESH_TOKEN: token },
        }), options)).AuthenticationResult
    } else if (google && typeof input.code === 'string' && typeof input.verifier === 'string') {
      result = await oauth(clientId, {
        grant_type: 'authorization_code', code: input.code, code_verifier: input.verifier, redirect_uri: origin + '/',
      })
    } else if (input.action === 'login' && typeof input.username === 'string' && typeof input.password === 'string') {
      result = (await cognito.send(new InitiateAuthCommand({
        AuthFlow: 'USER_PASSWORD_AUTH', ClientId: clientId,
        AuthParameters: { USERNAME: input.username, PASSWORD: input.password },
      }), options)).AuthenticationResult
    } else return reply(400, {})

    if (!result?.AccessToken || (!refresh && !result.RefreshToken)) return reply(401, {})
    const { sub, username } = claims(result.AccessToken)
    if (!sub || (input.expectedSub && sub !== input.expectedSub)) return reply(401, {})
    const email = result.IdToken && claims(result.IdToken).email
    // Refresh rotation is disabled. Keep the original fixed expiry on renewal.
    const cookie = refresh ? undefined :
      name + '=' + (google ? 'g.' : 'p.') + result.RefreshToken + '; Max-Age=' + lifetime + attributes
    return reply(200, {
      accessToken: result.AccessToken, expiresIn: result.ExpiresIn,
      username: email || username || (google ? 'Google account' : input.username), google,
    }, cookie)
  } catch (error) {
    const name = error instanceof Error ? error.name : ''
    if (name === 'UserNotConfirmedException') return reply(403, { name })
    if (['NotAuthorizedException', 'UserNotFoundException', 'InvalidParameterException'].includes(name)) {
      return reply(401, { name: 'NotAuthorizedException' })
    }
    return reply(503, {})
  }
}
