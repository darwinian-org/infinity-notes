import {useParams, useSearchParams} from 'react-router-dom'
import {BookNotesPage} from './book-notes-page'

export const BookPage = () => {
  const {bookId} = useParams()
  const [searchParams] = useSearchParams()

  if (!bookId) return null

  return (
    <BookNotesPage
      bookId={bookId}
      notePaths={['Welcome']}
      initiallyOpenChat={searchParams.get('chat') === '1'}
    />
  )
}
