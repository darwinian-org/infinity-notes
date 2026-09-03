// ABOUTME: The single implementation of the stable-pointer digest shared by the wave, the runner, and Worker parity tests.
// ABOUTME: Mirrors the Worker's stablePointer + sha256Json byte for byte: book_index is projected out, nothing is canonicalized.
import {createHash} from 'node:crypto'

// book_index evolves at activation and cannot be reconstructed from the
// incoming pointer, so the lock binds the pointer with it projected out. Key
// order is preserved: the Worker hashes JSON.stringify of the remaining keys.
export const stablePointer = (pointer) => {
  if (!pointer || typeof pointer !== 'object') return null
  const {book_index: _evolving, ...stable} = pointer
  return stable
}

export const stablePointerSha256 = (pointer) =>
  createHash('sha256').update(JSON.stringify(stablePointer(pointer))).digest('hex')
