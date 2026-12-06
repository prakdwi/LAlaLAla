/**
 * Bake a Roadies Fantasy export into public/roadies/state.json.
 *   npm run roadies            # newest ~/Downloads/roadies-fantasy-*.json
 *   npm run roadies -- file.json
 * Then commit and push; the site adopts the new state on the next visit.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

let file = process.argv[2]
if (!file) {
  const downloads = join(homedir(), 'Downloads')
  const candidates = readdirSync(downloads)
    .filter(name => /^roadies-fantasy-.*\.json$/.test(name))
    .map(name => join(downloads, name))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
  file = candidates[0]
  if (!file) {
    console.error('No roadies-fantasy-*.json in ~/Downloads. Press Export on the scoreboard first.')
    process.exit(1)
  }
}
const data = JSON.parse(readFileSync(file, 'utf8'))
if (!Array.isArray(data.teams)) {
  console.error(`${file} is not a scoreboard export`)
  process.exit(1)
}
data.bakedAt = Date.now()
writeFileSync('public/roadies/state.json', JSON.stringify(data))
const CATS = { elim: 1, imm: 2, perf: 3, taskDone: 1, bum: -2, taskWon: 5, semi: 10, final: 20 }
for (const team of data.teams) {
  const points = team.players.reduce(
    (sum, player) => sum + Object.entries(CATS).reduce((s, [k, v]) => s + (player.scores[k] || 0) * v, 0),
    0,
  )
  console.log(`${team.name}: ${points} pts`)
}
console.log(`Baked ${file} into public/roadies/state.json. Now: git commit -am "Roadies scores" && git push`)
