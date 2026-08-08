import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {describe, expect, it, vi} from 'vitest'
import {ConceptDictionary} from './concept-dictionary'
import {NotePreview} from '../interfaces/note'

const concept = (title: string): NotePreview => ({
  path: `concepts/${title}`,
  title,
  snippet: `${title} snippet`,
  type: 'concept',
})

const volumeConcept = (
  title: string,
  volume: 1 | 2 | 3 | 4,
): NotePreview => ({
  ...concept(title),
  volume,
})

describe('ConceptDictionary', () => {
  it('renders KaTeX in expanded concept snippets', async () => {
    const user = userEvent.setup()
    const {container} = render(
      <ConceptDictionary
        bookId="test-book"
        concepts={[{...concept('Entropy'), snippet: 'Relation: $dS/dt = I - O$.'}]}
      />,
    )

    await user.click(screen.getByRole('button', {name: 'Concept Dictionary (1 concepts)'}))

    expect(container.querySelector('.katex')).toBeInTheDocument()
  })

  it('should show Korean concepts after expanding the dictionary', async () => {
    const user = userEvent.setup()

    render(
      <ConceptDictionary
        bookId="test-book"
        concepts={[
          concept('개념적 혼성'),
          concept('레토리케'),
          concept('로고스'),
          concept('메타포라'),
        ]}
      />,
    )

    await user.click(screen.getByRole('button', {name: 'Concept Dictionary (4 concepts)'}))

    expect(screen.getByRole('button', {name: 'All'})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'ㄱ'})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'ㄹ'})).toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'A'})).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: '개념적 혼성'})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: '레토리케'})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: '로고스'})).toBeInTheDocument()
  })

  it('should filter Korean concepts by initial consonant', async () => {
    const user = userEvent.setup()

    render(
      <ConceptDictionary
        bookId="test-book"
        concepts={[concept('개념적 혼성'), concept('레토리케'), concept('로고스')]}
      />,
    )

    await user.click(screen.getByRole('button', {name: 'Concept Dictionary (3 concepts)'}))
    await user.click(screen.getByRole('button', {name: 'ㄹ'}))

    expect(screen.queryByRole('button', {name: '개념적 혼성'})).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: '레토리케'})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: '로고스'})).toBeInTheDocument()
  })

  it('should call onClickBacklink with the selected concept path', async () => {
    const user = userEvent.setup()
    const onClickBacklink = vi.fn()

    render(
      <ConceptDictionary
        bookId="test-book"
        concepts={[concept('개념적 혼성')]}
        onClickBacklink={onClickBacklink}
      />,
    )

    await user.click(screen.getByRole('button', {name: 'Concept Dictionary (1 concepts)'}))
    await user.click(screen.getByRole('button', {name: '개념적 혼성'}))

    expect(onClickBacklink).toHaveBeenCalledWith(
      expect.any(Object),
      'concepts/개념적 혼성',
    )
  })

  it('should expose a four-volume atlas without counting alias routes as models', async () => {
    const user = userEvent.setup()

    render(
      <ConceptDictionary
        bookId="test-book"
        concepts={[
          volumeConcept('Latticework', 1),
          volumeConcept('Relativity', 2),
          volumeConcept('System', 3),
          volumeConcept('Scarcity', 4),
          {
            ...concept('Economic Optimization'),
            status: 'alias',
            crossVolume: true,
          },
          {
            ...concept('Risk of Ruin'),
            status: 'merged',
            crossVolume: true,
          },
        ]}
      />,
    )

    await user.click(screen.getByRole('button', {name: 'Mental Models Atlas (4 models)'}))

    expect(screen.getByRole('group', {name: 'Filter mental models by volume'})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'All 4'})).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', {name: 'V1 1'})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'V2 1'})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'V3 1'})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'V4 1'})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Aliases 2'})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Latticework'})).toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Economic Optimization'})).not.toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Risk of Ruin'})).not.toBeInTheDocument()
  })

  it('should filter canonical models by volume and expose aliases separately', async () => {
    const user = userEvent.setup()

    render(
      <ConceptDictionary
        bookId="test-book"
        concepts={[
          volumeConcept('Latticework', 1),
          volumeConcept('System', 3),
          volumeConcept('Distribution', 3),
          {
            ...concept('Mathematical Optimization'),
            status: 'alias',
            crossVolume: true,
          },
          {
            ...concept('Risk of Ruin'),
            status: 'merged',
            crossVolume: true,
          },
        ]}
      />,
    )

    await user.click(screen.getByRole('button', {name: 'Mental Models Atlas (3 models)'}))
    await user.click(screen.getByRole('button', {name: 'V3 2'}))

    expect(screen.getByRole('button', {name: 'System'})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Distribution'})).toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Latticework'})).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', {name: 'Aliases 2'}))

    expect(screen.getByRole('button', {name: 'Mathematical Optimization'})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Risk of Ruin'})).toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'System'})).not.toBeInTheDocument()
  })

  it('should keep alphabet filters inside the selected volume', async () => {
    const user = userEvent.setup()

    render(
      <ConceptDictionary
        bookId="test-book"
        concepts={[
          volumeConcept('Latticework', 1),
          volumeConcept('Distribution', 3),
          volumeConcept('System', 3),
        ]}
      />,
    )

    await user.click(screen.getByRole('button', {name: 'Mental Models Atlas (3 models)'}))
    await user.click(screen.getByRole('button', {name: 'V3 2'}))

    expect(screen.getByRole('group', {name: 'Filter concepts by initial'})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'D'})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'S'})).toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'L'})).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', {name: 'D'}))

    expect(screen.getByRole('button', {name: 'D'})).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', {name: 'D'})).toHaveClass('bg-blue-100')
    expect(screen.getByRole('button', {name: 'D'})).not.toHaveClass('bg-white')
    expect(screen.getByRole('button', {name: 'S'})).toHaveClass('bg-white')
    expect(screen.getByRole('button', {name: 'Distribution'})).toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'System'})).not.toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Latticework'})).not.toBeInTheDocument()
  })

  it('should reset filters when the concept dataset changes', async () => {
    const user = userEvent.setup()
    const {rerender} = render(
      <ConceptDictionary
        bookId="test-book"
        concepts={[
          volumeConcept('System', 3),
          {
            ...concept('Mathematical Optimization'),
            status: 'alias',
            crossVolume: true,
          },
        ]}
      />,
    )

    await user.click(screen.getByRole('button', {name: 'Mental Models Atlas (1 models)'}))
    await user.click(screen.getByRole('button', {name: 'Aliases 1'}))

    rerender(
      <ConceptDictionary
        bookId="test-book"
        concepts={[volumeConcept('Scarcity', 4), volumeConcept('Trade-offs', 4)]}
      />,
    )

    expect(screen.getByRole('button', {name: 'All 2'})).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', {name: 'Scarcity'})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Trade-offs'})).toBeInTheDocument()
  })

  it('should retain the alphabetic dictionary for books without volume metadata', async () => {
    const user = userEvent.setup()

    render(
      <ConceptDictionary
        bookId="test-book"
        concepts={[concept('Analogy'), concept('Metaphor')]}
      />,
    )

    await user.click(screen.getByRole('button', {name: 'Concept Dictionary (2 concepts)'}))

    expect(screen.queryByRole('group', {name: 'Filter mental models by volume'})).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'A'})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'M'})).toBeInTheDocument()
  })
})
