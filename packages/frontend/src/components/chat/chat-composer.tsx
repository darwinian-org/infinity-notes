// ABOUTME: Input row for the chat: textarea with Enter-to-send, stop control

import React, {useState} from 'react'

interface Props {
  status: 'submitted' | 'streaming' | 'ready' | 'error'
  onSend: (text: string) => void
  onStop: () => void
}

export const ChatComposer: React.FC<Props> = ({status, onSend, onStop}) => {
  const [text, setText] = useState('')
  const busy = status === 'submitted' || status === 'streaming'

  const submit = () => {
    const trimmed = text.trim()
    if (!trimmed || busy) return
    onSend(trimmed)
    setText('')
  }

  return (
    <div className="flex items-end gap-2 border-t border-gray-200 p-3">
      <textarea
        className="max-h-32 flex-1 resize-none rounded-md border border-gray-300 px-3 py-2 text-base focus:outline-none focus:ring-1 focus:ring-gray-400"
        rows={1}
        value={text}
        placeholder="Ask about this book…"
        enterKeyHint="send"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault()
            submit()
          }
        }}
      />
      {busy ? (
        <button
          type="button"
          onClick={onStop}
          aria-label="Stop"
          className="rounded-md bg-gray-200 px-3 py-2 text-sm hover:bg-gray-300"
        >
          ■
        </button>
      ) : (
        <button
          type="button"
          onClick={submit}
          aria-label="Send"
          className="rounded-md bg-gray-900 px-3 py-2 text-sm text-white hover:bg-gray-700"
        >
          ➤
        </button>
      )}
    </div>
  )
}
