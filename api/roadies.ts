/**
 * Roadies Fantasy scoreboard backend: one shared state in a private Vercel Blob, one scorer account.
 *
 *   GET  /api/roadies                → { rev, updatedAt, state } or { rev: 0, state: null }
 *   POST /api/roadies?action=login   { user, password } → { token, user, exp }
 *   PUT  /api/roadies                Authorization: Bearer <token>, { rev, state } → saved copy
 *                                    409 with the current copy when `rev` is stale
 *
 * The account lives in ROADIES_USER / ROADIES_PASSWORD. Tokens are HMAC-signed with a secret
 * derived from the password, so changing the password signs everyone out.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { get, put } from '@vercel/blob'
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

const PATH = 'roadies/state.json'
const TOKEN_DAYS = 365

type Stored = { rev: number; updatedAt: number; state: unknown }

const secret = () =>
  createHash('sha256')
    .update(`roadies-token:${process.env.ROADIES_PASSWORD ?? ''}`)
    .digest()
const sign = (user: string, exp: number) => createHmac('sha256', secret()).update(`${user}:${exp}`).digest('base64url')
const same = (a: string, b: string) => {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

function verify(header: string | undefined) {
  const token = header?.replace(/^Bearer\s+/i, '') ?? ''
  const [user, expText, signature] = token.split('.')
  const exp = Number(expText)
  if (!user || !signature || !Number.isFinite(exp) || exp < Date.now()) return null
  return same(signature, sign(user, exp)) ? user : null
}

async function read(): Promise<Stored | null> {
  const result = await get(PATH, { access: 'private', useCache: false })
  if (!result || result.statusCode !== 200 || !result.stream) return null
  return JSON.parse(await new Response(result.stream).text()) as Stored
}
async function write(stored: Stored) {
  await put(PATH, JSON.stringify(stored), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
  })
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store')
  try {
    if (req.method === 'GET') {
      const stored = await read()
      return res.status(200).json(stored ?? { rev: 0, updatedAt: 0, state: null })
    }
    if (req.method === 'POST' && req.query.action === 'login') {
      const { user = '', password = '' } = (req.body ?? {}) as { user?: string; password?: string }
      const expectedUser = process.env.ROADIES_USER ?? ''
      const expectedPassword = process.env.ROADIES_PASSWORD ?? ''
      if (!expectedUser || !expectedPassword)
        return res.status(503).json({ error: 'The scorer account is not set up.' })
      if (!same(String(user).trim().toLowerCase(), expectedUser) || !same(String(password), expectedPassword))
        return res.status(401).json({ error: 'Wrong username or password.' })
      const exp = Date.now() + TOKEN_DAYS * 86400000
      return res
        .status(200)
        .json({ token: `${expectedUser}.${exp}.${sign(expectedUser, exp)}`, user: expectedUser, exp })
    }
    if (req.method === 'PUT') {
      const user = verify(req.headers.authorization)
      if (!user) return res.status(401).json({ error: 'Sign in to score.' })
      const { rev, state } = (req.body ?? {}) as { rev?: number; state?: { teams?: unknown } }
      if (!state || !Array.isArray(state.teams)) return res.status(400).json({ error: 'Not a scoreboard.' })
      const current = await read()
      if (current && current.rev !== Number(rev)) return res.status(409).json(current)
      const next: Stored = { rev: (current?.rev ?? 0) + 1, updatedAt: Date.now(), state }
      await write(next)
      return res.status(200).json(next)
    }
    res.setHeader('Allow', 'GET, POST, PUT')
    return res.status(405).json({ error: 'Method not allowed.' })
  } catch (error) {
    console.error(error)
    return res.status(500).json({ error: error instanceof Error ? error.message : 'Scoreboard storage failed.' })
  }
}
