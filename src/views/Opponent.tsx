import { plural } from '../core/words.ts'
import type { TeamLine } from '../core/types.ts'

const FEW = 5

export const total = (t: TeamLine): number => Object.values(t.maps).reduce((a, b) => a + b, 0)
export const byRounds = (teams: TeamLine[]): TeamLine[] => [...teams].sort((a, b) => total(b) - total(a) || a.name.localeCompare(b.name))

/** The opponents of the pack. Those with too few rounds for a set stand apart. */
export function Opponent({ teams, value, onChange }: { teams: TeamLine[]; value: string; onChange: (file: string) => void }) {
  const all = byRounds(teams)
  const options = (list: TeamLine[]) => list.map((t) => <option key={t.file} value={t.file}>{`${t.name} (${plural(total(t), 'round')})`}</option>)
  const few = all.filter((t) => total(t) < FEW)
  return (
    <label className="field">
      <span>Opponent</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options(all.filter((t) => total(t) >= FEW))}
        {few.length > 0 && <optgroup label={`Fewer than ${FEW} rounds in this pack`}>{options(few)}</optgroup>}
      </select>
    </label>
  )
}
