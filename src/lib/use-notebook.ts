import { useRef, useState } from 'react'
import { EXAMPLE, NOTEBOOK_VERSION, readNotebook, STORAGE_KEY, type Notebook } from './notebook'

type Snapshot = {
  notebook: Notebook
  showExample: boolean
  issue: 'read' | 'write' | null
}

function load(): Snapshot {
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

export function useNotebook() {
  const [snapshot, setSnapshot] = useState(load)
  const current = useRef(snapshot)

  function save(change: (snapshot: Snapshot) => Notebook, keepDraft = true) {
    const previous = current.current
    const notebook = change(previous)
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

  return { ...snapshot, ideas: snapshot.showExample ? [EXAMPLE] : snapshot.notebook.ideas, save }
}
