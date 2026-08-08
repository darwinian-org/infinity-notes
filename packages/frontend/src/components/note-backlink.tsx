import React, {MouseEvent} from 'react'
import {singleNoteUrl} from '../helpers/note-url'
import {NotePreview} from './note-preview'

interface Props {
  bookId: string
  path: string
  label?: string
  onClick?: (event: MouseEvent) => void
}

export const NoteBacklink: React.FC<React.PropsWithChildren<Props>> = ({
  bookId,
  path,
  label,
  onClick,
  children,
}) => {
  return (
    <NotePreview bookId={bookId} path={path}>
      <a className="text-blue-500" href={singleNoteUrl(bookId, path)} onClick={onClick}>
        {children ?? label ?? path.split('/').pop()}
      </a>
    </NotePreview>
  )
}
