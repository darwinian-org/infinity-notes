// ABOUTME: Applies a deny-by-default URL policy to Markdown links and images.
// ABOUTME: Extends react-markdown's safe defaults only for allowlisted base64 image media.

import {defaultUrlTransform} from 'react-markdown'

const SAFE_IMAGE_DATA = /^data:image\/(?:png|jpe?g|gif|webp|avif);base64,[a-z\d+/=\s]+$/i

export const markdownUrlTransform = (url: string, key: string) => {
  if (key === 'src' && SAFE_IMAGE_DATA.test(url)) return url
  return defaultUrlTransform(url)
}

export const isLocalMarkdownImage = (src: string) =>
  !/^[a-z][a-z\d+.-]*:/i.test(src) && !src.startsWith('//')
