// ABOUTME: Renders shared Markdown profiles with application-specific link and image adapters.
// ABOUTME: Keeps raw HTML inert and routes wiki links and local assets through Infinity Notes UI.

import type {MarkdownRenderMode} from '@infinity-notes/markdown'
import {
  markdownRehypePlugins,
  markdownRemarkPlugins,
} from '@infinity-notes/markdown/render'
import React, {type MouseEvent, type ReactNode} from 'react'
import ReactMarkdown, {type Components} from 'react-markdown'
import {NoteBacklink} from '../note-backlink'
import {NoteImage} from '../note-image'
import {isLocalMarkdownImage, markdownUrlTransform} from './url-policy'

interface Props {
  bookId: string
  markdown: string
  mode: MarkdownRenderMode
  onClickBacklink?: (event: MouseEvent, path: string) => void
}

const invalidImageFallback = (alt: string | undefined): ReactNode =>
  alt ? (
    <span role="img" aria-label={alt}>
      {alt}
    </span>
  ) : null

export const MarkdownDocument: React.FC<Props> = ({
  bookId,
  markdown,
  mode: _mode,
  onClickBacklink,
}) => {
  const components: Components = {
    a: ({node, children, ...props}) => {
      const target = node?.properties.dataInfinityNotePath
      if (typeof target === 'string') {
        return (
          <NoteBacklink
            bookId={bookId}
            path={target}
            onClick={(event) => onClickBacklink?.(event, target)}
          >
            {children}
          </NoteBacklink>
        )
      }
      if (!props.href) return <span>{children}</span>
      return (
        <a {...props} target="_blank" rel="noreferrer">
          {children}
        </a>
      )
    },
    img: ({node: _node, src, alt, title, width, height, ...props}) => {
      if (!src) return invalidImageFallback(alt)
      if (isLocalMarkdownImage(src)) {
        return (
          <NoteImage
            bookId={bookId}
            src={src}
            alt={alt ?? ''}
            title={title}
            width={typeof width === 'number' ? width : undefined}
            height={typeof height === 'number' ? height : undefined}
          />
        )
      }
      return (
        <img
          src={src}
          alt={alt ?? ''}
          title={title}
          width={width}
          height={height}
          loading="lazy"
          {...props}
        />
      )
    },
    table: ({node: _node, children, ...props}) => (
      <div className="markdown-table-container">
        <table {...props}>{children}</table>
      </div>
    ),
  }

  return (
    <ReactMarkdown
      remarkPlugins={[...markdownRemarkPlugins] as any}
      rehypePlugins={[...markdownRehypePlugins] as any}
      components={components}
      urlTransform={markdownUrlTransform}
      skipHtml
    >
      {markdown}
    </ReactMarkdown>
  )
}
