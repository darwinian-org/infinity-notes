// ABOUTME: Tests the chat composer: submit, streaming state, stop control
import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {describe, expect, it, vi} from 'vitest'
import {ChatComposer} from './chat-composer'

describe('ChatComposer', () => {
  it('should send trimmed text on Enter and clear the input', async () => {
    const onSend = vi.fn()
    render(<ChatComposer status="ready" onSend={onSend} onStop={() => {}} />)

    const input = screen.getByRole('textbox')
    await userEvent.type(input, '  hello  {Enter}')

    expect(onSend).toHaveBeenCalledWith('hello')
    expect(input).toHaveValue('')
  })

  it('should not send empty input', async () => {
    const onSend = vi.fn()
    render(<ChatComposer status="ready" onSend={onSend} onStop={() => {}} />)

    await userEvent.type(screen.getByRole('textbox'), '{Enter}')

    expect(onSend).not.toHaveBeenCalled()
  })

  it('should offer stop instead of send while streaming', async () => {
    const onStop = vi.fn()
    render(<ChatComposer status="streaming" onSend={() => {}} onStop={onStop} />)

    await userEvent.click(screen.getByRole('button', {name: /stop/i}))

    expect(onStop).toHaveBeenCalled()
  })
})
