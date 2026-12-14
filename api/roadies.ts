/**
 * Roadies Fantasy scoreboard backend: one shared state in a private Vercel Blob, one scorer account.
 *
 *   GET  /api/roadies                → { rev, updatedAt, state } or { rev: 0, state: null }
 *   POST /api/roadies?action=login   { user, password } → { token, user, exp }
 *   PUT  /api/roadies                Authorization: Bearer <token>, { rev, state } → saved copy
 *                                    409 with the current copy when `rev` is stale
 *
 * The account lives in ROADIES_USER / ROADIES_PASSWORD (see _lib.ts).
 */
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { documentHandler } from './_lib.js'

type Scoreboard = { teams: unknown[] }
const isScoreboard = (state: unknown): state is Scoreboard =>
  typeof state === 'object' && state !== null && Array.isArray((state as Scoreboard).teams)

export default function handler(req: VercelRequest, res: VercelResponse) {
  return documentHandler<Scoreboard>(req, res, 'roadies/state.json', isScoreboard)
}
