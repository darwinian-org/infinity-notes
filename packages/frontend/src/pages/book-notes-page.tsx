import {useEffect, useState} from 'react'
import {
  getCachedBookMeta,
  getCachedNote,
  getCachedPreviews,
  populateNoteCache,
} from '../api/cache'
import {BookChat} from '../components/chat/book-chat'
import {Header} from '../components/header'
import {Layout} from '../components/layout'
import {Notes} from '../components/notes'
import {Note, NotePreview} from '../interfaces/note'

interface Props {
  bookId: string
  notePaths: string[]
  initiallyOpenChat?: boolean
}

const humanizeBookId = (bookId: string): string =>
  bookId
    .split('-')
    .filter(Boolean)
    .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
    .join(' ')

export const BookNotesPage: React.FC<Props> = ({
  bookId,
  notePaths,
  initiallyOpenChat = false,
}) => {
  const [notes, setNotes] = useState<Note[]>([])
  const [previews, setPreviews] = useState<NotePreview[]>([])
  const [loading, setLoading] = useState(true)
  const [bookTitle, setBookTitle] = useState(() => humanizeBookId(bookId))

  useEffect(() => {
    let cancelled = false

    setBookTitle(humanizeBookId(bookId))

    getCachedBookMeta(bookId)
      .then((book) => {
        if (!cancelled && book) setBookTitle(book.title)
      })
      .catch(() => {
        // Metadata is optional reading chrome; the humanized title remains usable.
      })

    return () => {
      cancelled = true
    }
  }, [bookId])

  useEffect(() => {
    let cancelled = false

    setLoading(true)
    Promise.all([
      getCachedPreviews(bookId),
      Promise.all(notePaths.map((notePath) => getCachedNote(bookId, notePath))),
    ])
      .then(([nextPreviews, nextNotes]) => {
        if (cancelled) return
        const loadedNotes = nextNotes.filter((note): note is Note => Boolean(note))
        populateNoteCache(bookId, loadedNotes)
        setPreviews(nextPreviews)
        setNotes(loadedNotes)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [bookId, notePaths.join('|')])

  const concepts = previews
    .filter((preview) => preview.type === 'concept')
    .sort((a, b) => a.title.localeCompare(b.title))

  return (
    <Layout>
      <Header title={bookTitle} bookId={bookId} />
      {loading ? (
        <div className="flex-1 md:p-8 p-5 text-gray-500">Loading notes...</div>
      ) : (
        <Notes bookId={bookId} initialNotes={notes} concepts={concepts} />
      )}
      <BookChat
        bookId={bookId}
        initiallyOpen={initiallyOpenChat}
        starterQuestions={previews
          .filter((preview) => preview.type === 'thread')
          .slice(0, 3)
          .map((preview) => `What is "${preview.title}" about?`)}
      />
    </Layout>
  )
}
