const basename = (notePath: string): string => {
  return notePath.split('/').pop() || notePath
}

export const resolveNotePath = (
  linkName: string,
  allNotes: Array<{path: string}>,
): string | null => {
  const result = resolveNotePathResult(linkName, allNotes)
  if (result.status === 'resolved') return result.path
  if (result.status === 'ambiguous') {
    console.warn(`Ambiguous link "${linkName}" matches: ${result.paths.join(', ')}`)
    return result.paths[0]
  }
  return null
}

export type NotePathResolution =
  | {status: 'resolved'; path: string}
  | {status: 'ambiguous'; paths: string[]}
  | {status: 'unresolved'}

export const resolveNotePathResult = (
  linkName: string,
  allNotes: Array<{path: string}>,
): NotePathResolution => {
  const exact = allNotes.find((note) => note.path === linkName)
  if (exact) return {status: 'resolved', path: exact.path}

  const linkBasename = basename(linkName)
  const matches = allNotes.filter((note) => basename(note.path) === linkBasename)

  if (matches.length === 1) return {status: 'resolved', path: matches[0].path}
  if (matches.length > 1) {
    return {status: 'ambiguous', paths: matches.map(({path}) => path)}
  }

  return {status: 'unresolved'}
}
