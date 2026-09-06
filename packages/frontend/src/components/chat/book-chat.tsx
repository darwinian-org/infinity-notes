// ABOUTME: Floating chat widget for book pages: collapsed circle bottom-left,
// ABOUTME: expands to a panel (desktop) or bottom sheet (mobile)

import React, {useEffect, useState} from 'react'
import {useNavigate} from 'react-router-dom'
import {useChat} from '@ai-sdk/react'
import clsx from 'clsx'
import {PortalBody} from '../portal-body'
import {useMediaQuery} from '../../helpers/use-media-query'
import {singleNoteUrl} from '../../helpers/note-url'
import {getBookChat} from './chat-store'
import {ChatMessages} from './chat-messages'
import {ChatComposer} from './chat-composer'

interface Props {
  bookId: string
  starterQuestions?: string[]
  initiallyOpen?: boolean
}

export const BookChat: React.FC<Props> = ({
  bookId,
  starterQuestions = [],
  initiallyOpen = false,
}) => {
  const [open, setOpen] = useState(initiallyOpen)

  useEffect(() => {
    setOpen(initiallyOpen)
  }, [bookId, initiallyOpen])

  const isDesktop = useMediaQuery('(min-width: 768px)')
  const navigate = useNavigate()
  const {messages, sendMessage, status, stop} = useChat({chat: getBookChat(bookId)})

  // The mobile sheet is a fixed bottom panel, so the iOS keyboard opens over
  // it: dvh tracks the layout viewport, not the visual one. Follow the visual
  // viewport while the keyboard is up and let go when it settles.
  const sheetRef = React.useRef<HTMLDivElement>(null)
  const sheetOpen = open && !isDesktop
  useEffect(() => {
    const el = sheetRef.current
    const viewport = window.visualViewport
    if (!el || !sheetOpen || !viewport) return
    const apply = () => {
      const keyboard = window.innerHeight - viewport.height - viewport.offsetTop
      if (keyboard > 24) {
        el.style.height = `${viewport.height}px`
        el.style.bottom = `${Math.max(0, keyboard)}px`
      } else {
        el.style.height = ''
        el.style.bottom = ''
      }
    }
    viewport.addEventListener('resize', apply)
    viewport.addEventListener('scroll', apply)
    apply()
    return () => {
      viewport.removeEventListener('resize', apply)
      viewport.removeEventListener('scroll', apply)
      el.style.height = ''
      el.style.bottom = ''
    }
  }, [sheetOpen])

  return (
    <PortalBody>
      {open ? (
        <div
          ref={!isDesktop ? sheetRef : undefined}
          className={clsx(
            'fixed z-40 flex flex-col overflow-hidden bg-white shadow-2xl ring-1 ring-gray-200',
            isDesktop
              ? 'bottom-4 left-4 h-[560px] w-[380px] rounded-xl'
              : 'inset-x-0 bottom-0 h-[85dvh] rounded-t-xl',
          )}
        >
          <div className="flex items-center justify-between border-b border-gray-200 px-4 py-2">
            <span className="text-sm font-medium">Chat with this book</span>
            <button
              type="button"
              aria-label="Close chat"
              className="px-1 text-gray-400 hover:text-gray-700"
              onClick={() => setOpen(false)}
            >
              ×
            </button>
          </div>
          {messages.length === 0 ? (
            <div className="flex flex-1 flex-col gap-2 p-4 text-sm text-gray-500">
              <p>Ask anything about this book.</p>
              {starterQuestions.map((question) => (
                <button
                  key={question}
                  type="button"
                  className="rounded-md border border-gray-200 px-3 py-2 text-left hover:bg-gray-50"
                  onClick={() => sendMessage({text: question})}
                >
                  {question}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto">
              <ChatMessages
                bookId={bookId}
                messages={messages}
                onNavigate={(path) => navigate(singleNoteUrl(bookId, path))}
              />
            </div>
          )}
          <ChatComposer
            status={status}
            onSend={(text) => sendMessage({text})}
            onStop={stop}
          />
        </div>
      ) : (
        <button
          type="button"
          aria-label="Chat about this book"
          onClick={() => setOpen(true)}
          className="fixed bottom-4 left-4 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-gray-900 text-lg text-white shadow-lg hover:bg-gray-700"
        >
          ✳
        </button>
      )}
    </PortalBody>
  )
}
