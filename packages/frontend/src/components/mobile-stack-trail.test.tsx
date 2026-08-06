import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {describe, expect, it, vi} from 'vitest'
import {Note} from '../interfaces/note'
import {MobileStackTrail} from './mobile-stack-trail'

const note = (path: string, title: string): Note => ({
  path,
  title,
  snippet: '',
  markdown: `# ${title}`,
  linkedFromNotes: [],
})

describe('MobileStackTrail', () => {
  it('should expose one edge for each preceding note', () => {
    render(
      <MobileStackTrail
        notes={[
          note('first', 'First page'),
          note('second', 'Second page'),
          note('third', 'Third page'),
        ]}
        onSelect={() => {}}
      />,
    )

    expect(screen.getByRole('button', {name: 'Open First page'})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Open Second page'})).toBeInTheDocument()
    expect(screen.getByText('First page')).toBeInTheDocument()
    expect(screen.getByText('Second page')).toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Open Third page'})).not.toBeInTheDocument()
  })

  it('should select the represented stack index', async () => {
    const onSelect = vi.fn()
    const user = userEvent.setup()

    render(
      <MobileStackTrail
        notes={[
          note('first', 'First page'),
          note('second', 'Second page'),
          note('third', 'Third page'),
        ]}
        onSelect={onSelect}
      />,
    )

    await user.click(screen.getByRole('button', {name: 'Open Second page'}))

    expect(onSelect).toHaveBeenCalledWith(1)
  })

  it('should cap visible edges and disclose omitted pages', () => {
    render(
      <MobileStackTrail
        notes={[
          note('one', 'One'),
          note('two', 'Two'),
          note('three', 'Three'),
          note('four', 'Four'),
          note('five', 'Five'),
          note('six', 'Six'),
          note('seven', 'Seven'),
        ]}
        onSelect={() => {}}
      />,
    )

    expect(screen.getByText('+2 earlier pages')).toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Open One'})).not.toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Open Two'})).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Open Three'})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Open Six'})).toBeInTheDocument()
  })
})
