import {render, screen} from '@testing-library/react'
import {MemoryRouter} from 'react-router-dom'
import {describe, expect, it} from 'vitest'
import {Header} from './header'

describe('Header', () => {
  it('renders compact catalog, book, and About navigation', () => {
    render(
      <MemoryRouter>
        <Header
          title="The Complete Conversations with God"
          bookId="complete-conversations-with-god"
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('link', {name: 'Oh My Beliefs home'})).toHaveAttribute(
      'href',
      '/',
    )
    expect(
      screen.getByRole('link', {name: 'The Complete Conversations with God'}),
    ).toHaveAttribute(
      'href',
      '/books/complete-conversations-with-god',
    )
    expect(screen.getByRole('link', {name: 'About this book'})).toHaveAttribute(
      'href',
      '/books/complete-conversations-with-god/About',
    )
    expect(screen.queryByText('Oh My Beliefs')).not.toBeInTheDocument()
    expect(screen.queryByText('About')).not.toBeInTheDocument()
  })

  it('keeps the complete title in one truncatable line', () => {
    render(
      <MemoryRouter>
        <Header
          title="The Complete Conversations with God"
          bookId="complete-conversations-with-god"
        />
      </MemoryRouter>,
    )

    const title = screen.getByRole('link', {
      name: 'The Complete Conversations with God',
    })
    expect(title).toHaveAttribute('title', 'The Complete Conversations with God')
    expect(title).toHaveClass('truncate')
  })
})
