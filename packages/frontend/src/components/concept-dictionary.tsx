import {NotePreview} from '../interfaces/note'
import clsx from 'clsx'
import React, {useEffect, useMemo, useState} from 'react'
import {buildConceptIndex} from './concept-dictionary-helpers'
import {NoteMarkdown} from './note-markdown'

interface Props {
  bookId: string
  concepts: NotePreview[]
  onClickBacklink?: (event: React.MouseEvent, path: string) => void
}

type AtlasScope = 'all' | '1' | '2' | '3' | '4' | 'aliases'

export const ConceptDictionary: React.FC<Props> = ({bookId, concepts, onClickBacklink}) => {
  const [expanded, setExpanded] = useState(false)
  const [activeScope, setActiveScope] = useState<AtlasScope>('all')
  const [activeBucket, setActiveBucket] = useState('all')
  const datasetKey = concepts.map((concept) => concept.path).join('\u0000')
  const canonicalModels = useMemo(
    () => concepts.filter((concept) => concept.volume && !concept.status),
    [concepts],
  )
  const aliasRoutes = useMemo(
    () => concepts.filter((concept) => concept.status === 'alias' || concept.status === 'merged'),
    [concepts],
  )
  const hasVolumeMetadata = canonicalModels.length > 0
  const scopedConcepts = useMemo(() => {
    if (!hasVolumeMetadata) return concepts
    if (activeScope === 'aliases') return aliasRoutes
    if (activeScope === 'all') return canonicalModels
    return canonicalModels.filter((concept) => concept.volume === Number(activeScope))
  }, [activeScope, aliasRoutes, canonicalModels, concepts, hasVolumeMetadata])
  const conceptIndex = useMemo(() => buildConceptIndex(scopedConcepts), [scopedConcepts])
  const activeConcepts =
    activeBucket === 'all'
      ? conceptIndex.all
      : conceptIndex.buckets.find((bucket) => bucket.key === activeBucket)?.concepts ||
        conceptIndex.all

  useEffect(() => {
    setActiveScope('all')
    setActiveBucket('all')
  }, [datasetKey])

  if (!concepts.length) return null

  const selectScope = (scope: AtlasScope) => {
    setActiveScope(scope)
    setActiveBucket('all')
  }
  const volumeCount = (volume: 1 | 2 | 3 | 4) =>
    canonicalModels.filter((concept) => concept.volume === volume).length

  return (
    <div
      className={clsx(
        'rounded-md px-6 py-4 mb-1',
        hasVolumeMetadata
          ? 'border border-slate-200 bg-gradient-to-br from-slate-50 via-white to-amber-50/60'
          : 'border border-gray-200 bg-gray-50',
      )}
    >
      <button
        type="button"
        className="min-h-11 text-left text-gray-700 text-lg font-medium"
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
      >
        {hasVolumeMetadata
          ? `Mental Models Atlas (${canonicalModels.length} models)`
          : `Concept Dictionary (${concepts.length} concepts)`}
      </button>

      {expanded && (
        <>
          {hasVolumeMetadata && (
            <div
              role="group"
              aria-label="Filter mental models by volume"
              className="mt-4 flex flex-wrap gap-2 border-y border-slate-200 py-3"
            >
              {(
                [
                  ['all', 'All', canonicalModels.length],
                  ['1', 'V1', volumeCount(1)],
                  ['2', 'V2', volumeCount(2)],
                  ['3', 'V3', volumeCount(3)],
                  ['4', 'V4', volumeCount(4)],
                  ['aliases', 'Aliases', aliasRoutes.length],
                ] as const
              ).map(([scope, label, count]) => (
                <button
                  key={scope}
                  type="button"
                  aria-pressed={activeScope === scope}
                  onClick={() => selectScope(scope)}
                  className={clsx(
                    'min-h-11 rounded-full border px-3.5 text-sm font-medium transition-colors md:min-h-9',
                    activeScope === scope
                      ? 'border-slate-800 bg-slate-800 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400 hover:text-slate-900',
                  )}
                >
                  {label} {count}
                </button>
              ))}
            </div>
          )}

          <div
            role="group"
            aria-label="Filter concepts by initial"
            className="flex flex-wrap gap-1 mt-4"
          >
            <button
              type="button"
              onClick={() => setActiveBucket('all')}
              aria-pressed={activeBucket === 'all'}
              className={clsx(
                'min-h-11 min-w-11 rounded-md px-3 text-sm font-medium md:min-h-8 md:min-w-8',
                activeBucket === 'all'
                  ? 'bg-blue-100 text-blue-700'
                  : 'bg-white text-gray-600 hover:bg-blue-50',
              )}
            >
              All
            </button>
            {conceptIndex.buckets.map((bucket) => (
              <button
                key={bucket.key}
                type="button"
                onClick={() => setActiveBucket(bucket.key)}
                aria-pressed={activeBucket === bucket.key}
                className={clsx(
                  'h-11 min-w-11 rounded-md px-2 text-sm font-medium md:h-8 md:min-w-8',
                  activeBucket === bucket.key
                    ? 'bg-blue-100 text-blue-700'
                    : 'bg-white text-gray-600 hover:bg-blue-50',
                )}
              >
                {bucket.label}
              </button>
            ))}
          </div>

          <div className="grid md:grid-cols-2 grid-cols-1 gap-3 mt-4">
            {activeConcepts.map((concept) => (
              <button
                key={concept.path}
                type="button"
                aria-label={concept.title}
                onClick={(event) => onClickBacklink?.(event, concept.path)}
                className="min-h-11 text-left bg-white rounded-md px-4 py-3 text-gray-600 hover:bg-blue-50"
              >
                <h4 className="text-sm font-medium">{concept.title}</h4>
                <NoteMarkdown
                  bookId={bookId}
                  markdown={concept.snippet}
                  mode="preview"
                  size="sm"
                  onClickBacklink={onClickBacklink}
                />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
