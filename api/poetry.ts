/**
 * The poetry shelf: one JSON document of poems in the private Blob store.
 *
 *   GET  /api/poetry                → { rev, updatedAt, state: { poems } } or state null
 *   POST /api/poetry?action=login   { user, password } → { token }
 *   PUT  /api/poetry                Bearer token, { rev, state: { poems } }
 */
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { documentHandler } from './_lib.js'

type Poem = {
  id: string
  title: string
  body: string
  date?: string
  note?: string
  color?: string
  /** where it sits: plank index from the top, and left edge as a fraction of the plank */
  shelf?: number
  x?: number
  /** lying on its side; flat books stack on each other */
  flat?: boolean
  /** when it was last placed, so stacks keep their order */
  t?: number
}
type Shelf = { poems: Poem[] }

const isShelf = (state: unknown): state is Shelf =>
  typeof state === 'object' &&
  state !== null &&
  Array.isArray((state as Shelf).poems) &&
  (state as Shelf).poems.every(
    poem => poem && typeof poem.id === 'string' && typeof poem.title === 'string' && typeof poem.body === 'string',
  ) &&
  JSON.stringify(state).length < 2_000_000

export default function handler(req: VercelRequest, res: VercelResponse) {
  return documentHandler<Shelf>(req, res, 'poetry/shelf.json', isShelf)
}
