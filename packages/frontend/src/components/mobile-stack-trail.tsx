import React from 'react'
import {Note} from '../interfaces/note'

const maxVisibleEdges = 4

interface Props {
  notes: Note[]
  onSelect: (index: number) => void
}

export const MobileStackTrail: React.FC<Props> = ({notes, onSelect}) => {
  const previousNotes = notes.slice(0, -1)
  const hiddenCount = Math.max(0, previousNotes.length - maxVisibleEdges)
  const visibleNotes = previousNotes.slice(-maxVisibleEdges)

  if (!previousNotes.length) return null

  return (
    <nav className="mobile-stack-trail" aria-label="Reading stack">
      {hiddenCount > 0 && (
        <span className="mobile-stack-trail-count">+{hiddenCount} earlier pages</span>
      )}
      {visibleNotes.map((note, visibleIndex) => {
        const index = hiddenCount + visibleIndex

        return (
          <button
            key={`${index}-${note.path}`}
            type="button"
            className="mobile-stack-trail-edge"
            aria-label={`Open ${note.title}`}
            data-mobile-stack-edge
            style={{'--mobile-stack-edge-offset': `${visibleIndex * 4}px`} as React.CSSProperties}
            onClick={() => onSelect(index)}
          >
            <span className="mobile-stack-trail-edge-title" aria-hidden="true">
              {note.title}
            </span>
          </button>
        )
      })}
    </nav>
  )
}
