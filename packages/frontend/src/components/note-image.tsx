// ABOUTME: Renders a note image with book-relative sources resolved to the
// ABOUTME: worker asset route

import React from 'react'
import {assetUrl} from '../helpers/asset-url'

interface Props {
  bookId: string
  src: string
  alt: string
  title?: string
  width?: number
  height?: number
}

export const NoteImage: React.FC<Props> = ({
  bookId,
  src,
  alt,
  title,
  width,
  height,
}) => (
  <img
    src={assetUrl(bookId, src)}
    alt={alt}
    title={title}
    width={width}
    height={height}
    loading="lazy"
  />
)
