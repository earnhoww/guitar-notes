import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Check, ChevronRight, CloudCheck, Download, FileMusic, Guitar, HardDrive, PanelLeftClose, PanelLeftOpen, Plus, Upload } from 'lucide-react'
import { AccountDialog } from './components/account-dialog'
import { IdeaWorkspace } from './components/idea-workspace'
import { Button } from './components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './components/ui/dialog'
import { Input } from './components/ui/input'
import { formatKey, type AccidentalSpelling } from './lib/music'
import { EXAMPLE, mergeIdeas, newIdea, readNotebook, type Idea } from './lib/notebook'
import { useChordPlayback } from './lib/use-chord-playback'
import { loadBrowserNotebook, useNotebook } from './lib/use-notebook'
import type { Cloud, Session } from './lib/cloud'
import { combineNotebooks } from './lib/cloud-notebook'

type DialogMode = 'create' | 'rename' | 'delete'
const SIDEBAR_PREFERENCE = 'guitar-notes:sidebar-collapsed'

function readSidebarOpen() {
  try {
    return localStorage.getItem(SIDEBAR_PREFERENCE) !== 'true'
  } catch {
    return true
  }
}

export function App({ cloud, initialSession, googleError, restoreError }: {
  cloud: Cloud | null; initialSession: Session | null; googleError: boolean; restoreError: boolean
}) {
  const [session, setSession] = useState(initialSession)
  const [showError, setShowError] = useState(googleError || restoreError)
  return <>
    {showError && <div className="sync-notice" role="alert">
      <p>{googleError ? 'Google sign-in did not finish. Try again with the same account.'
        : 'Could not restore your cloud session. You are using the browser notebook. Reload to retry.'}</p>
      <Button size="sm" variant="outline" onClick={() => setShowError(false)}>Dismiss</Button>
    </div>}
    <NotebookApp key={session?.draftKey ?? 'browser'} cloud={cloud} session={session}
      onSession={next => { setShowError(false); setSession(next) }} />
  </>
}

const syncLabels = {
  loading: 'Loading…', saved: 'Cloud synced', pending: 'Unsaved edits', saving: 'Saving…',
  conflict: 'Sync paused', failed: 'Sync failed', expired: 'Session expired', 'too-large': 'Notebook too large',
}

function NotebookApp({ cloud, session, onSession }: {
  cloud: Cloud | null; session: Session | null; onSession: (session: Session | null) => void
}) {
  const { notebook, ideas, issue, showExample, save, sync, ready, retry, discardDraft, keepBoth } = useNotebook(session)
  const [browser] = useState(() => session ? loadBrowserNotebook() : null)
  const waiting = !!session && (!ready || sync === 'loading')
  const paused = !!sync && ['conflict', 'failed', 'expired', 'too-large'].includes(sync)
  const playback = useChordPlayback()
  const [sidebarOpen, setSidebarOpen] = useState(readSidebarOpen)
  const [accidentalSpelling, setAccidentalSpelling] = useState<AccidentalSpelling>('sharps')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [dialog, setDialog] = useState<DialogMode | null>(null)
  const [title, setTitle] = useState('')
  const [backupResult, setBackupResult] = useState<{ text: string; error?: boolean } | null>(null)
  const importInput = useRef<HTMLInputElement>(null)
  const newButton = useRef<HTMLButtonElement>(null)
  const sidebarToggle = useRef<HTMLButtonElement>(null)
  const dialogTrigger = useRef<HTMLElement | null>(null)
  const selected = ideas.find((idea) => idea.id === selectedId) ?? ideas[0]
  const sidebarAction = sidebarOpen ? 'Collapse notebook sidebar' : 'Expand notebook sidebar'

  function toggleSidebar() {
    setSidebarOpen(!sidebarOpen)
    try {
      localStorage.setItem(SIDEBAR_PREFERENCE, String(sidebarOpen))
    } catch {
      // The sidebar can still be toggled for the current session.
    }
  }

  function updateIdea(id: string, change: (idea: Idea) => Idea) {
    save(({ notebook: current, showExample: sample }) => ({
      ...current,
      ideas: sample && id === EXAMPLE.id
        ? [change(EXAMPLE)]
        : current.ideas.map((idea) => idea.id === id ? change(idea) : idea),
    }))
  }

  function showDialog(mode: DialogMode) {
    dialogTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setTitle(mode === 'rename' ? selected.title : '')
    setDialog(mode)
  }

  function submitIdea(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (dialog === 'delete' && selected) {
      save(({ notebook: current }) => ({ ...current, ideas: current.ideas.filter((idea) => idea.id !== selected.id) }))
      setSelectedId(null)
    } else {
      const name = title.trim()
      if (!name) return
      if (dialog === 'rename' && selected) {
        updateIdea(selected.id, (idea) => ({ ...idea, title: name }))
      } else {
        const idea = { ...newIdea(), title: name }
        save(({ notebook: current }) => ({ ...current, ideas: [idea, ...current.ideas] }))
        setSelectedId(idea.id)
      }
    }
    setDialog(null)
  }

  function exportBackup() {
    const data = new Blob([JSON.stringify(notebook, null, 2)], { type: 'application/json' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(data)
    link.download = 'guitar-notes-backup.json'
    link.click()
    const url = link.href
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setBackupResult({ text: 'Backup downloaded.' })
  }

  function copyBrowserIdeas() {
    if (!browser) return
    const merged = combineNotebooks(notebook, browser.notebook)
    const added = merged.ideas.length - notebook.ideas.length
    if (added) save(() => merged)
    setBackupResult({ text: added ? `Copied ${added} browser ${added === 1 ? 'idea' : 'ideas'}.` : 'These ideas are already in your account.' })
  }

  async function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const imported = readNotebook(await file.text())
      if (!imported.ideas.length) {
        setBackupResult({ text: 'This backup has no ideas to import.' })
        return
      }
      const saved = save(({ notebook: current }) => ({
        ...current, ideas: mergeIdeas(current.ideas, imported.ideas),
      }), false)
      setBackupResult(saved
        ? { text: `${imported.ideas.length} ${imported.ideas.length === 1 ? 'idea' : 'ideas'} imported.` }
        : { text: 'Browser storage could not save the imported ideas.', error: true })
    } catch (error) {
      setBackupResult({ text: error instanceof Error ? error.message : 'The backup could not be read.', error: true })
    }
  }

  return (
    <div className="notebook-app" data-sidebar-open={sidebarOpen}>
      <a className="skip-link" href="#workspace">Skip to workspace</a>
      <aside id="notebook-sidebar" className="sidebar" aria-label="Notebook sidebar" hidden={!sidebarOpen}>
        <div className="brand">
          <span className="brand-mark"><Guitar size={24} strokeWidth={1.8} aria-hidden="true" /></span>
          <span className="brand-name">Guitar Notes</span>
        </div>
        <div className="idea-library">
          <Button ref={newButton} className="new-idea" disabled={waiting} onClick={() => showDialog('create')}><Plus /> New idea</Button>
          <div className="sidebar-label"><span>Saved ideas</span><span aria-label={`${notebook.ideas.length} saved ideas`}>{notebook.ideas.length}</span></div>
          <nav className="idea-list" aria-label="Ideas">
            {ideas.map((idea) => (
              <Button key={idea.id} variant="ghost" className="idea-link" aria-current={idea.id === selected?.id ? 'true' : undefined}
                onClick={() => setSelectedId(idea.id)}>
                <FileMusic aria-hidden="true" />
                <span className="idea-link-text">
                  <span>{idea.title}</span>
                  <small>{showExample ? 'Example idea' : idea.key ? formatKey(idea.key) : `${idea.chords.length} ${idea.chords.length === 1 ? 'chord' : 'chords'}`}</small>
                </span>
              </Button>
            ))}
            {!waiting && ideas.length === 0 && <p className="library-empty">No saved ideas yet.</p>}
          </nav>
        </div>
        <div className="sidebar-bottom">
          <div className="sidebar-label">Notebook backup</div>
          <Button variant="ghost" className="backup-action" disabled={!!session && !ready} onClick={exportBackup}><Download /> Export JSON</Button>
          <Button variant="ghost" className="backup-action" disabled={waiting} onClick={() => importInput.current?.click()}><Upload /> Import JSON</Button>
          <input ref={importInput} type="file" className="sr-only" aria-label="Import notebook backup" accept=".json,application/json"
            tabIndex={-1} onChange={(event) => void importBackup(event)} />
          {backupResult && <p role={backupResult.error ? 'alert' : 'status'} className={backupResult.error ? 'backup-error' : 'backup-result'}>{backupResult.text}</p>}
          <div className="storage-caption">{session
            ? <><CloudCheck size={15} aria-hidden="true" /> Cloud notebook</>
            : <><HardDrive size={15} aria-hidden="true" /> Stored in this browser</>}</div>
        </div>
      </aside>

      <div className="main-area">
        <div className="topbar">
          <div className="topbar-location">
            <Button ref={sidebarToggle} type="button" variant="ghost" size="icon-sm" className="sidebar-toggle"
              aria-controls="notebook-sidebar" aria-expanded={sidebarOpen} aria-label={sidebarAction} title={sidebarAction}
              onClick={toggleSidebar}>
              {sidebarOpen ? <PanelLeftClose aria-hidden="true" /> : <PanelLeftOpen aria-hidden="true" />}
            </Button>
            <div className="breadcrumb">
              {selected && <><span className="current-crumb">{selected.title}</span></>}
            </div>
          </div>
          <div className="topbar-status">
            <span className="save-status" data-error={Boolean(issue) || paused} role={issue ? 'alert' : 'status'}>
              {sync ? <>{sync === 'saved' && <CloudCheck size={15} />} {syncLabels[sync]}</> :
                issue === 'read' ? 'Saved notebook could not be read' : issue === 'write' ? 'Changes could not be saved' :
                showExample ? 'Example idea' : <><Check size={15} aria-hidden="true" /> Saved locally</>}
            </span>
            {issue === 'write' && <Button size="sm" variant="outline" onClick={() => save(({ notebook: current }) => current)}>Retry save</Button>}
            {cloud && <AccountDialog cloud={cloud} session={session} onChange={onSession}
              blocked={issue === 'write'} expired={sync === 'expired'} unsaved={!!ready && sync !== 'saved'}
              copyIdeas={!waiting && !paused && browser?.notebook.ideas.length ? copyBrowserIdeas : undefined} />}
          </div>
        </div>
        {paused && <div className="sync-notice" role="alert">
          {sync === 'failed' && <>
            <p>{ready ? 'Could not sync your draft. Check your connection and retry.' : 'Could not load your cloud notebook. Check your connection and retry.'}</p>
            <Button variant="outline" size="sm" onClick={retry}>Retry</Button>
          </>}
          {sync === 'expired' && <p>Sign in again to resume syncing.</p>}
          {sync === 'too-large' && <p>This notebook exceeds the 2 MiB limit. Export a backup, then remove some ideas to resume syncing.</p>}
          {sync === 'conflict' && <>
            <p>Your notebook changed elsewhere. Keep both to add your edits as separate ideas, or discard your draft and use the cloud version.</p>
            <Button size="sm" variant="outline" onClick={() => { if (window.confirm('Discard this draft and load the cloud version?')) discardDraft() }}>Use cloud version</Button>
            <Button size="sm" onClick={keepBoth}>Keep both</Button>
          </>}
          {ready && <Button size="sm" variant="ghost" onClick={exportBackup}><Download /> Export draft</Button>}
        </div>}
        {waiting ? (
          <main className="empty-workspace" id="workspace" tabIndex={-1}>
            <h1>{sync === 'loading' ? 'Opening notebook…' : 'Cloud notebook unavailable'}</h1>
          </main>
        ) : selected ? (
          <IdeaWorkspace key={selected.id} idea={selected} onChange={(change) => updateIdea(selected.id, change)}
            accidentalSpelling={accidentalSpelling} onAccidentalSpellingChange={setAccidentalSpelling} playback={playback}
            onRename={() => showDialog('rename')} onDelete={() => showDialog('delete')} />
        ) : (
          <main className="empty-workspace" id="workspace" tabIndex={-1}>
            <span className="empty-icon"><Guitar size={28} aria-hidden="true" /></span>
            <h1>Your songwriting notebook</h1>
            <p>Start an idea to collect chord shapes and playing notes.</p>
            <Button onClick={() => showDialog('create')}><Plus /> New idea</Button>
            {session && !paused && !!browser?.notebook.ideas.length && <Button variant="outline" onClick={copyBrowserIdeas}>Copy browser ideas</Button>}
          </main>
        )}
      </div>

      <Dialog open={dialog !== null} onOpenChange={(open) => { if (!open) setDialog(null) }}>
        <DialogContent className="idea-dialog" showCloseButton={false} onCloseAutoFocus={(event) => {
          event.preventDefault()
          const trigger = dialogTrigger.current
          if (trigger?.isConnected) trigger.focus()
          else if (sidebarOpen) newButton.current?.focus()
          else sidebarToggle.current?.focus()
        }}>
          <form onSubmit={submitIdea}>
            <DialogHeader>
              <DialogTitle>{dialog === 'create' ? 'New idea' : dialog === 'rename' ? 'Rename idea' : 'Delete idea?'}</DialogTitle>
              <DialogDescription>
                {dialog === 'delete' ? `“${selected?.title}” and its chords and playing notes will be removed.` : 'Give the idea a title you can find later.'}
              </DialogDescription>
            </DialogHeader>
            {dialog !== 'delete' && (
              <label className="stacked-field dialog-field">
                <span>Title</span>
                <Input value={title} placeholder="Untitled idea" required autoComplete="off"
                  onChange={(event) => setTitle(event.target.value)} />
              </label>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(null)}>Cancel</Button>
              <Button type="submit" variant={dialog === 'delete' ? 'destructive' : 'default'} disabled={dialog !== 'delete' && !title.trim()}>
                {dialog === 'create' ? 'Create idea' : dialog === 'rename' ? 'Save title' : 'Delete idea'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
