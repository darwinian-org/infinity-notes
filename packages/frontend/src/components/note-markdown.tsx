// ABOUTME: Wraps the shared Markdown renderer with Infinity Notes typography and sizing.
// ABOUTME: Requires an explicit render mode at product call sites while retaining document compatibility.

import type {MarkdownRenderMode} from '@infinity-notes/markdown'
import clsx from 'clsx'
import React, {type MouseEvent} from 'react'
import {MarkdownDocument} from './markdown/markdown-document'

interface Props {
  bookId: string
  markdown: string
  style?: React.CSSProperties
  size?: 'sm' | 'md'
  mode?: MarkdownRenderMode
  onClickBacklink?: (event: MouseEvent, path: string) => void
}

export const NoteMarkdown: React.FC<Props> = ({
  bookId,
  markdown,
  onClickBacklink,
  style,
  size = 'md',
  mode = 'document',
}) => (
  <div
    className={clsx('prose w-auto', size === 'sm' ? 'prose-sm' : 'prose-md')}
    data-markdown-mode={mode}
    style={style}
  >
    <MarkdownDocument
      bookId={bookId}
      markdown={markdown}
      mode={mode}
      onClickBacklink={onClickBacklink}
    />
  </div>
)
