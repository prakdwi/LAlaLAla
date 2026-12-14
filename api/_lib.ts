/**
 * Shared by the small site backends (/api/roadies, /api/poetry): one scorer/author account,
 * HMAC tokens, and a JSON document kept in the private Vercel Blob store with a revision
 * number for optimistic writes. Files starting with an underscore are not deployed as functions.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { get, put } from '@vercel/blob'
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

const TOKEN_DAYS = 365

export type Stored<T> = { rev: number; updatedAt: number; state: T }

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

/** the user named by a valid bearer token, or null */
export function verify(header: string | undefined) {
  const token = header?.replace(/^Bearer\s+/i, '') ?? ''
  const [user, expText, signature] = token.split('.')
  const exp = Number(expText)
  if (!user || !signature || !Number.isFinite(exp) || exp < Date.now()) return null
  return same(signature, sign(user, exp)) ? user : null
}

/** answers a login POST for the single account held in ROADIES_USER / ROADIES_PASSWORD */
export function login(req: VercelRequest, res: VercelResponse) {
  const { user = '', password = '' } = (req.body ?? {}) as { user?: string; password?: string }
  const expectedUser = process.env.ROADIES_USER ?? ''
  const expectedPassword = process.env.ROADIES_PASSWORD ?? ''
  if (!expectedUser || !expectedPassword) return res.status(503).json({ error: 'The account is not set up.' })
  if (!same(String(user).trim().toLowerCase(), expectedUser) || !same(String(password), expectedPassword))
    return res.status(401).json({ error: 'Wrong username or password.' })
  const exp = Date.now() + TOKEN_DAYS * 86400000
  return res.status(200).json({ token: `${expectedUser}.${exp}.${sign(expectedUser, exp)}`, user: expectedUser, exp })
}

export async function read<T>(path: string): Promise<Stored<T> | null> {
  const result = await get(path, { access: 'private', useCache: false })
  if (!result || result.statusCode !== 200 || !result.stream) return null
  return JSON.parse(await new Response(result.stream).text()) as Stored<T>
}
export async function write<T>(path: string, stored: Stored<T>) {
  await put(path, JSON.stringify(stored), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
  })
}

/**
 * One handler shape for a document: GET reads, POST ?action=login signs in, PUT replaces the
 * state when the caller's revision matches (409 with the current copy otherwise).
 */
export async function documentHandler<T>(
  req: VercelRequest,
  res: VercelResponse,
  path: string,
  valid: (state: unknown) => state is T,
) {
  res.setHeader('Cache-Control', 'no-store')
  try {
    if (req.method === 'GET') {
      const stored = await read<T>(path)
      return res.status(200).json(stored ?? { rev: 0, updatedAt: 0, state: null })
    }
    if (req.method === 'POST' && req.query.action === 'login') return login(req, res)
    if (req.method === 'PUT') {
      const user = verify(req.headers.authorization)
      if (!user) return res.status(401).json({ error: 'Sign in first.' })
      const { rev, state } = (req.body ?? {}) as { rev?: number; state?: unknown }
      if (!valid(state)) return res.status(400).json({ error: 'That is not the right kind of document.' })
      const current = await read<T>(path)
      if (current && current.rev !== Number(rev)) return res.status(409).json(current)
      const next: Stored<T> = { rev: (current?.rev ?? 0) + 1, updatedAt: Date.now(), state }
      await write(path, next)
      return res.status(200).json(next)
    }
    res.setHeader('Allow', 'GET, POST, PUT')
    return res.status(405).json({ error: 'Method not allowed.' })
  } catch (error) {
    console.error(error)
    return res.status(500).json({ error: error instanceof Error ? error.message : 'Storage failed.' })
  }
}
