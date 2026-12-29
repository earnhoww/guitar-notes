import { useEffect, useRef, useState } from 'react'
import { CloudNotebook, type SyncState } from './cloud-notebook'
import type { Session } from './cloud'
import { EXAMPLE, NOTEBOOK_VERSION, readNotebook, STORAGE_KEY, type Notebook } from './notebook'

type Snapshot = {
  notebook: Notebook
  showExample: boolean
  issue: 'read' | 'write' | null
  sync?: SyncState
  ready?: boolean
}

export function loadBrowserNotebook(): Snapshot {
  const empty: Notebook = { version: NOTEBOOK_VERSION, ideas: [] }
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === null) return { notebook: empty, showExample: true, issue: null }
    const notebook = readNotebook(stored)
    if (new Set(notebook.ideas.map((idea) => idea.id)).size !== notebook.ideas.length) {
      throw new Error('Duplicate idea IDs in saved notebook.')
    }
    return { notebook, showExample: false, issue: null }
  } catch {
    return { notebook: empty, showExample: false, issue: 'read' }
  }
}

export function useNotebook(session: Session | null) {
  const [snapshot, setSnapshot] = useState<Snapshot>(() => session
    ? { notebook: { version: NOTEBOOK_VERSION, ideas: [] }, showExample: false, issue: null, sync: 'loading' }
    : loadBrowserNotebook())
  const current = useRef(snapshot)
  const controller = useRef<CloudNotebook | null>(null)

  useEffect(() => {
    if (!session) return
    const previousController = controller.current
    controller.current = new CloudNotebook(session, (sync, notebook) => {
      const previous = current.current
      const next = { ...previous, sync, notebook: notebook ?? previous.notebook, ready: previous.ready || !!notebook }
      current.current = next
      setSnapshot(next)
    })
    return controller.current.start(previousController)
  }, [session])

  const dirty = session && snapshot.ready && snapshot.sync !== 'saved'
  useEffect(() => {
    if (!dirty) return
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function save(change: (snapshot: Snapshot) => Notebook, keepDraft = true) {
    const previous = current.current
    const notebook = change(previous)
    if (session) {
      if (!previous.ready || previous.sync === 'loading') return false
      controller.current?.edit(notebook)
      return true
    }
    let issue: Snapshot['issue'] = previous.issue
    if (issue !== 'read') {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(notebook))
        issue = null
      } catch {
        issue = 'write'
      }
    }
    if (!issue || keepDraft) {
      const next: Snapshot = { notebook, showExample: false, issue }
      current.current = next
      setSnapshot(next)
    }
    return issue === null
  }

  return {
    ...snapshot, ideas: snapshot.showExample ? [EXAMPLE] : snapshot.notebook.ideas, save,
    retry: () => void controller.current?.reload(),
    discardDraft: () => controller.current?.useCloud(),
    keepBoth: () => controller.current?.keepBoth(),
  }
}
