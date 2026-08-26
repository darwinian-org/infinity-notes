// ABOUTME: Renders the chat transcript: user text, assistant markdown with
// ABOUTME: clickable note citations, and tool-activity status lines

import React from 'react'
import {UIMessage} from 'ai'
import {NoteMarkdown} from '../note-markdown'

interface Props {
  bookId: string
  messages: UIMessage[]
  onNavigate: (notePath: string) => void
}

export const ChatMessages: React.FC<Props> = ({bookId, messages, onNavigate}) => (
  <div className="flex flex-col gap-3 px-4 py-3">
    {messages.map((message) => (
      <div key={message.id}>
        {message.parts.map((part, index) => {
          if (part.type === 'text') {
            return message.role === 'assistant' ? (
              <NoteMarkdown
                key={index}
                bookId={bookId}
                markdown={part.text}
                mode="chat"
                size="sm"
                onClickBacklink={(event, path) => {
                  event.preventDefault()
                  onNavigate(path)
                }}
              />
            ) : (
              <p
                key={index}
                className="ml-auto max-w-[85%] rounded-lg bg-gray-100 px-3 py-2 text-sm"
              >
                {part.text}
              </p>
            )
          }
          if (part.type === 'tool-search_notes' || part.type === 'tool-read_note') {
            const done = 'state' in part && part.state === 'output-available'
            return (
              <p key={index} className="text-xs italic text-gray-400">
                {part.type === 'tool-search_notes' ? 'Searched notes' : 'Read a note'}
                {done ? '' : '…'}
              </p>
            )
          }
          return null
        })}
      </div>
    ))}
  </div>
)
