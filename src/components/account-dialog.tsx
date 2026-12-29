import { useState, type FormEvent } from 'react'
import { Cloud, CloudOff, LogOut, UserRound } from 'lucide-react'
import type { Cloud as CloudClient, Session } from '../lib/cloud'
import { startGoogle } from '../lib/google-auth'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog'
import { Input } from './ui/input'

type Mode = 'signIn' | 'register' | 'confirm'
const titles = { signIn: 'Sign in', register: 'Create account', confirm: 'Confirm account' }
const descriptions = {
  signIn: 'Open your cloud notebook. Ideas saved in this browser stay separate.',
  register: 'Create a cloud notebook with your email and a password.',
  confirm: 'Enter the confirmation code sent to your email.',
}

function authError(error: unknown, local?: boolean) {
  if (!(error instanceof Error)) return 'Could not sign in. Please try again.'
  const account = local ? 'username' : 'email'
  switch (error.name) {
    case 'SessionEndpointMissing': return 'Sign-in is unavailable on this site. The session endpoint is missing.'
    case 'NotAuthorizedException':
    case 'UserNotFoundException': return 'Check your ' + account + ' and password.'
    case 'UsernameExistsException': return 'That ' + account + ' is already registered. Try signing in.'
    case 'InvalidPasswordException': return 'Use at least 8 characters with uppercase, lowercase, a number and a symbol.'
    case 'InvalidParameterException': return 'Check your ' + account + ' and password.'
    case 'CodeMismatchException': return 'Check the confirmation code and try again.'
    default: return 'Could not reach the sign-in service. Check your connection and try again.'
  }
}

export function AccountDialog({ cloud, session, onChange, expired, unsaved, copyIdeas, blocked }: {
  cloud: CloudClient
  session: Session | null
  onChange: (next: Session | null) => void
  expired: boolean
  unsaved: boolean
  copyIdeas?: () => void
  blocked: boolean
}) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<Mode>('signIn')
  const [username, setUsername] = useState(session?.login.username ?? '')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const googleOnly = expired && session?.login.google
  const instructions = cloud.config.local ? {
    ...descriptions,
    register: 'Create a local Floci account. Use a test password.',
    confirm: 'Enter the local confirmation code 123456.',
  } : descriptions
  const showGoogle = cloud.config.oauthOrigin && (!session || googleOnly) && mode !== 'confirm'

  async function googleSignIn() {
    setBusy(true)
    setError('')
    try {
      await startGoogle(cloud.config, session?.login.sub)
    } catch {
      setError('Could not start Google sign-in. Allow tab storage and try again.')
    } finally {
      setBusy(false)
    }
  }

  function changeMode(next: Mode) {
    setMode(next)
    setConfirmed(false)
    setCode('')
    setError('')
  }

  function close() {
    setOpen(false)
    setPassword('')
    changeMode('signIn')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    const name = username.trim()
    try {
      if (mode === 'register' && !await cloud.register(name, password)) {
        changeMode('confirm')
        return
      }
      if (mode === 'confirm') {
        await cloud.confirm(name, code.trim())
        changeMode('signIn')
        setConfirmed(true)
        return
      }
      const next = await cloud.signIn(name, password, session?.login.sub)
      close()
      onChange(next)
    } catch (cause) {
      if (cause instanceof Error && cause.name === 'UserNotConfirmedException') changeMode('confirm')
      else setError(authError(cause, cloud.config.local))
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    if (unsaved && !window.confirm('Changes have not reached the cloud. Export JSON first to keep a backup. Sign out anyway?')) return
    setBusy(true)
    try {
      await session?.signOut()
      close()
      onChange(null)
    } catch {
      setError('Could not confirm sign-out. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={next => {
      if (busy) return
      if (next) setOpen(true)
      else close()
    }}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" disabled={blocked} className="account-button">
          {session ? <UserRound /> : <Cloud />}
          <span>{session && !expired ? session.login.username : 'Sign in'}</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="idea-dialog account-dialog" showCloseButton={!busy}>
        {session && !expired ? (
          <>
            <DialogHeader>
              <DialogTitle>Cloud notebook</DialogTitle>
              <DialogDescription>Signed in as <strong>{session.login.username}</strong>. Sign out to return to your browser notebook.</DialogDescription>
            </DialogHeader>
            {copyIdeas && <div className="copy-browser">
              <p>Copy saved ideas from this browser into your account. The originals will stay here.</p>
              <Button variant="outline" onClick={() => { copyIdeas(); close() }}>Copy browser ideas</Button>
            </div>}
            {error && <p role="alert" className="backup-error">{error}</p>}
            <DialogFooter>
              <Button variant="outline" disabled={busy} onClick={signOut}><LogOut /> Sign out</Button>
              <Button disabled={busy} onClick={close}>Done</Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={submit}>
            <DialogHeader>
              <DialogTitle>{expired ? 'Sign in again' : titles[mode]}</DialogTitle>
              <DialogDescription>{expired ? 'Your session expired. Sign in to resume syncing.' : instructions[mode]}</DialogDescription>
            </DialogHeader>
            {showGoogle && <Button type="button" className="mt-4 w-full" variant="outline"
              disabled={busy} onClick={googleSignIn}>Continue with Google</Button>}
            {showGoogle && !googleOnly && <div className="auth-divider">or</div>}
            {!googleOnly && <label className="stacked-field dialog-field">
              <span>{cloud.config.local ? 'Username' : 'Email'}</span>
              <Input type={cloud.config.local ? 'text' : 'email'} autoComplete="username" required readOnly={expired || mode === 'confirm'} maxLength={128}
                value={username} onChange={event => setUsername(event.target.value)} />
            </label>}
            {mode === 'confirm' ? (
              <label className="stacked-field dialog-field">
                <span>Confirmation code</span>
                <Input autoComplete="one-time-code" inputMode="numeric" required value={code} onChange={event => setCode(event.target.value)} />
              </label>
            ) : !googleOnly && (
              <label className="stacked-field dialog-field">
                <span>Password</span>
                <Input type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  required minLength={mode === 'register' ? 8 : 1} value={password} onChange={event => setPassword(event.target.value)} />
                {mode === 'register' && <small>Use 8+ characters, including uppercase, lowercase, a number and a symbol.</small>}
              </label>
            )}
            {error && <p role="alert" className="backup-error">{error}</p>}
            {confirmed && <p role="status" className="backup-result">Account confirmed. Sign in to open your notebook.</p>}
            <DialogFooter>
              {expired ? (
                <Button type="button" variant="ghost" disabled={busy} onClick={signOut}><CloudOff /> Sign out</Button>
              ) : (
                <Button type="button" variant="ghost" disabled={busy} onClick={() => changeMode(mode === 'signIn' ? 'register' : 'signIn')}>
                  {mode === 'signIn' ? 'Create account' : 'Back to sign in'}
                </Button>
              )}
              {!googleOnly && <Button type="submit" disabled={busy || !username.trim()}>{busy ? 'Please wait…' : titles[mode]}</Button>}
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
