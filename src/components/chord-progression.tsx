import { useState, type RefObject } from 'react'
import {
  closestCenter, DndContext, DragOverlay, KeyboardSensor, PointerSensor, pointerWithin,
  useSensor, useSensors, type CollisionDetection, type UniqueIdentifier,
} from '@dnd-kit/core'
import { rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripHorizontal } from 'lucide-react'
import { analyzeHarmony, type Key } from '../lib/music'
import type { Chord } from '../lib/notebook'
import { ChordDiagram } from './chord-diagram'
import { Button } from './ui/button'

function ChordFace({ chord, musicalKey, nextChordName }: { chord: Chord; musicalKey: Key | null; nextChordName?: string }) {
  const automatic = chord.manualRole ? undefined : analyzeHarmony(chord.name, musicalKey, nextChordName)[0]
  const role = chord.manualRole ?? automatic?.role
  const context = automatic?.kind === 'borrowed' ? `Possible borrowing from ${automatic.sources.join(', ')}` :
    automatic?.kind === 'secondary' ? `Secondary dominant resolving to ${automatic.target}` : undefined
  return (
    <>
      <span className="chord-title">{chord.name}</span>
      <ChordDiagram shape={chord.shape} />
      <span className="chord-role">
        {role && <span className={chord.manualRole ? 'role-chip manual-chip' : 'role-chip'} data-harmony={automatic?.kind} title={context}>
          {role}{context && <span className="sr-only"> {context}</span>}
        </span>}
      </span>
    </>
  )
}

function SortableChord({ chord, musicalKey, nextChordName, position, selected, canReorder, onSelect }: {
  chord: Chord
  musicalKey: Key | null
  nextChordName?: string
  position: number
  selected: boolean
  canReorder: boolean
  onSelect: (id: string) => void
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: chord.id,
    disabled: !canReorder,
    transition: { duration: 140, easing: 'ease-out' },
  })

  return (
    <div ref={setNodeRef} className="chord-tile" data-dragging={isDragging || undefined} data-sortable={canReorder || undefined}
      style={{ transform: CSS.Translate.toString(transform), transition }}>
      <button type="button" className="chord-card" aria-pressed={selected} onClick={() => onSelect(chord.id)}>
        <span className="sr-only">Chord {position}: </span>
        <ChordFace chord={chord} musicalKey={musicalKey} nextChordName={nextChordName} />
      </button>
      {canReorder && (
        <Button ref={setActivatorNodeRef} {...attributes} {...listeners} type="button" variant="ghost" size="icon-sm"
          className="chord-drag-handle" aria-label={`Reorder ${chord.name}, chord ${position}`} title="Drag to reorder">
          <GripHorizontal aria-hidden="true" />
        </Button>
      )}
    </div>
  )
}

export function ChordProgression({ chords, musicalKey, selectedId, gridRef, onSelect, onReorder }: {
  chords: Chord[]
  musicalKey: Key | null
  selectedId?: string
  gridRef: RefObject<HTMLDivElement | null>
  onSelect: (id: string) => void
  onReorder: (id: string, targetId: string) => void
}) {
  const [activeId, setActiveId] = useState<UniqueIdentifier | null>(null)
  const activeIndex = chords.findIndex((chord) => chord.id === activeId)
  const activeChord = chords[activeIndex]
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates, scrollBehavior: 'auto' }),
  )

  const detectDrop: CollisionDetection = (args) => {
    const pointer = args.pointerCoordinates
    const grid = gridRef.current?.getBoundingClientRect()
    if (pointer && grid) {
      if (pointer.x < grid.left || pointer.x > grid.right || pointer.y < grid.top || pointer.y > grid.bottom) return []
      const matches = pointerWithin(args)
      if (matches.length) return matches
    }
    return closestCenter(args)
  }

  function describeChord(id: UniqueIdentifier) {
    const position = chords.findIndex((chord) => chord.id === id)
    return position < 0 ? 'Chord' : `${chords[position].name}, chord ${position + 1} of ${chords.length}`
  }

  return (
    <DndContext sensors={sensors} collisionDetection={detectDrop}
      accessibility={{
        screenReaderInstructions: {
          draggable: 'Press Space or Enter to pick up a chord. Use the arrow keys to move it, then press Space or Enter to drop it. Press Escape to cancel.',
        },
        announcements: {
          onDragStart: ({ active }) => `Picked up ${describeChord(active.id)}.`,
          onDragOver: ({ active, over }) => over && active.id !== over.id ? `Over ${describeChord(over.id)}.` : undefined,
          onDragEnd: ({ active, over }) => {
            if (!over || active.id === over.id) return 'Chord order unchanged.'
            return `Moved to position ${chords.findIndex((chord) => chord.id === over.id) + 1} of ${chords.length}.`
          },
          onDragCancel: () => 'Reorder cancelled.',
        },
      }}
      onDragStart={({ active }) => setActiveId(active.id)}
      onDragCancel={() => setActiveId(null)}
      onDragEnd={({ active, over }) => {
        setActiveId(null)
        if (over && active.id !== over.id) onReorder(String(active.id), String(over.id))
      }}>
      <SortableContext items={chords.map((chord) => chord.id)} strategy={rectSortingStrategy}>
        <div ref={gridRef} className="chord-grid">
          {chords.map((chord, index) => (
            <SortableChord key={chord.id} chord={chord} musicalKey={musicalKey} nextChordName={chords[index + 1]?.name} position={index + 1}
              selected={selectedId === chord.id} canReorder={chords.length > 1} onSelect={onSelect} />
          ))}
        </div>
      </SortableContext>
      <DragOverlay dropAnimation={null}>
        {activeChord && (
          <div className="chord-card chord-card-overlay" aria-hidden="true">
            <span className="chord-drag-handle"><GripHorizontal size={16} /></span>
            <ChordFace chord={activeChord} musicalKey={musicalKey} nextChordName={chords[activeIndex + 1]?.name} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}
