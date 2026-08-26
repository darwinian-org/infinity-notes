import React, {useEffect, useRef, useState} from 'react'
import {Note, NotePreview} from '../interfaces/note'
import {NoteMarkdown} from './note-markdown'
import {NoteLinks} from './note-links'
import {useNavigate} from 'react-router-dom'
import {ConceptDictionary} from './concept-dictionary'
import {ThreadBreadcrumb} from './thread-breadcrumb'
import {getCachedNote} from '../api/cache'
import {noteStackUrl} from '../helpers/note-url'
import {MobileStackTrail} from './mobile-stack-trail'

interface Props {
  bookId: string
  initialNotes?: Note[]
  concepts?: NotePreview[]
}

export const NotesFallback: React.FC<Props> = ({
  bookId,
  initialNotes = [],
  concepts = [],
}) => {
  const navigate = useNavigate()
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const [viewNotes, setViewNotes] = useState<Note[]>(initialNotes)

  useEffect(() => {
    setViewNotes(initialNotes)
  }, [initialNotes])

  const activeNote = viewNotes[viewNotes.length - 1]

  useEffect(() => {
    scrollRef.current?.scrollTo?.({top: 0})
  }, [activeNote?.path])

  if (!activeNote) return null

  const activateStackAt = (index: number) => {
    const newNotes = viewNotes.slice(0, index + 1)
    setViewNotes(newNotes)
    navigate(noteStackUrl(bookId, newNotes.map((note) => note.path)))
  }

  const onClickBacklink = async (
    event: React.MouseEvent,
    path: string,
  ) => {
    event.preventDefault()

    const appendNote = await getCachedNote(bookId, path)
    if (!appendNote) return

    const existingIndex = viewNotes.findIndex((note) => note.path === appendNote.path)
    if (existingIndex >= 0) {
      activateStackAt(existingIndex)
      return
    }

    const newNotes = [...viewNotes, appendNote]
    setViewNotes(newNotes)
    navigate(noteStackUrl(bookId, newNotes.map((note) => note.path)))
  }

  return (
    <div ref={scrollRef} className="fallback flex-1 overflow-y-auto px-5 py-5 md:px-8 md:py-8">
      <MobileStackTrail notes={viewNotes} onSelect={activateStackAt} />
      <div className="mobile-active-note">
        <section data-note-path={activeNote.path}>
          <ThreadBreadcrumb note={activeNote} onClickBacklink={onClickBacklink} />
          {activeNote.type && (
            <span className="mt-4 inline-block text-xs font-medium text-gray-400 uppercase">
              {activeNote.type}
            </span>
          )}
          <NoteMarkdown
            bookId={bookId}
            markdown={activeNote.markdown}
            mode="document"
            onClickBacklink={onClickBacklink}
          />
          <NoteLinks
            bookId={bookId}
            note={activeNote}
            onClickBacklink={onClickBacklink}
          />
        </section>
        <ConceptDictionary
          bookId={bookId}
          concepts={concepts}
          onClickBacklink={onClickBacklink}
        />
      </div>
    </div>
  )
}
