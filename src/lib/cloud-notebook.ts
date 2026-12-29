import { SaveConflict, SessionExpired, type CloudCopy, type Session } from './cloud.ts'
import { mergeIdeas, readNotebook, type Notebook } from './notebook.ts'

export type SyncState = 'loading' | 'saved' | 'pending' | 'saving' | 'failed' | 'expired' | 'conflict' | 'too-large'

export function combineNotebooks(cloud: Notebook, draft: Notebook): Notebook {
  const existing = new Map(cloud.ideas.map(idea => [idea.id, JSON.stringify(idea)]))
  const additions = draft.ideas.filter(idea => existing.get(idea.id) !== JSON.stringify(idea))
  return { ...cloud, ideas: mergeIdeas(cloud.ideas, additions) }
}

// One controller per signed-in workspace. Edits during a PUT must wait for its new ETag.
export class CloudNotebook {
  private readonly session: Pick<Session, 'load' | 'save' | 'draftKey'>
  private draft?: CloudCopy
  private latest?: CloudCopy
  private timer?: ReturnType<typeof setTimeout>
  private active = false
  private writing = false
  private problem?: 'failed' | 'expired'
  private onChange: (status: SyncState, notebook?: Notebook) => void

  constructor(session: Pick<Session, 'load' | 'save' | 'draftKey'>, onChange: CloudNotebook['onChange']) {
    this.session = session
    this.onChange = onChange
  }

  start(previous?: CloudNotebook | null) {
    this.active = true
    // Reauthentication in the same workspace must also work when storage is full.
    if (previous?.session.draftKey === this.session.draftKey) this.draft = previous.draft
    try {
      const stored = !this.draft && sessionStorage.getItem(this.session.draftKey)
      if (stored) {
        const { notebook, etag } = JSON.parse(stored)
        this.draft = { notebook: readNotebook(JSON.stringify(notebook)), etag }
      }
    } catch {
      // A blocked storage API must not prevent loading the cloud notebook.
    }
    void this.reload()
    return () => {
      this.active = false
      clearTimeout(this.timer)
    }
  }

  private remember() {
    try {
      if (this.draft) sessionStorage.setItem(this.session.draftKey, JSON.stringify(this.draft))
      else sessionStorage.removeItem(this.session.draftKey)
    } catch {
      // The in-memory copy remains editable and exportable.
    }
  }

  async reload() {
    this.onChange('loading', this.draft?.notebook)
    try {
      const latest = await this.session.load()
      if (!this.active) return
      this.problem = undefined
      this.latest = latest
      if (!this.draft || JSON.stringify(latest.notebook) === JSON.stringify(this.draft.notebook)) {
        this.useCloud()
      } else if (this.draft.etag !== latest.etag) {
        this.onChange('conflict', this.draft.notebook)
      } else {
        this.edit(this.draft.notebook)
      }
    } catch (error) {
      if (this.active) this.fail(error)
    }
  }

  private fail(error: unknown) {
    this.problem = error instanceof SessionExpired ? 'expired' : 'failed'
    this.onChange(this.problem, this.draft?.notebook)
  }

  useCloud() {
    if (!this.latest) return
    this.draft = undefined
    this.remember()
    this.onChange('saved', this.latest.notebook)
  }

  keepBoth() {
    if (!this.latest || !this.draft) return
    const notebook = combineNotebooks(this.latest.notebook, this.draft.notebook)
    this.draft = undefined
    this.edit(notebook)
  }

  edit(notebook: Notebook) {
    if (!this.active || (!this.latest && !this.draft)) return
    const etag = this.draft ? this.draft.etag : this.latest?.etag ?? null
    this.draft = { notebook, etag }
    this.remember()
    clearTimeout(this.timer)
    if (this.problem) this.onChange(this.problem, notebook)
    else if (this.writing) this.onChange('saving', notebook)
    else if (etag !== this.latest?.etag) this.onChange('conflict', notebook)
    else if (new Blob([JSON.stringify(notebook)]).size > 2 * 1024 * 1024) this.onChange('too-large', notebook)
    else {
      this.onChange('pending', notebook)
      this.timer = setTimeout(() => void this.flush(), 600)
    }
  }

  async flush() {
    clearTimeout(this.timer)
    if (this.writing || !this.draft || !this.active || this.draft.etag !== this.latest?.etag) return
    this.writing = true
    const sent = this.draft
    this.onChange('saving', sent.notebook)
    try {
      const etag = await this.session.save(sent)
      if (!this.active) return
      this.latest = { notebook: sent.notebook, etag }
      this.writing = false
      if (sent === this.draft) this.useCloud()
      else {
        this.draft.etag = etag
        this.edit(this.draft.notebook)
      }
    } catch (error) {
      this.writing = false
      if (!this.active) return
      if (error instanceof SaveConflict) await this.reload()
      else this.fail(error)
    }
  }
}
