/** The marker signs a coach would draw for each kind of clue, centred on 0,0. */
const P: Record<string, { d: string; colour: string; dots?: boolean }> = {
  smoke: { d: 'M-15 3C-19-7-9-17 0-15 11-17 19-7 14 2 17 12 5 18-2 14-11 18-18 11-15 3M-8 2C-9-5-2-9 3-7 9-5 8 3 3 5 0 7-3 6-4 3', colour: 'var(--ink)' },
  star: { d: 'M0-17 5-6 17-5 8 3 11 15 0 9-11 15-8 3-17-5-5-6Z', colour: 'var(--ink)' },
  flash: { d: 'M0-19V-8M0 8V19M-19 0H-8M8 0H19M-13-13-6-6M6 6 13 13M13-13 6-6M-6 6-13 13', colour: 'var(--amber)' },
  scan: { d: 'M-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0M-9 7A11 11 0 0 1-9-7M9-7A11 11 0 0 1 9 7M-14 12A18 18 0 0 1-14-12M14-12A18 18 0 0 1 14 12', colour: 'var(--violet)' },
  stun: { d: 'M-16 2C-12-10-8-10-6 0S0 10 3 0 9-10 15-2M-12 13 12 13', colour: 'var(--amber)' },
  damage: { d: 'M0-18C3-9 13-6 12 5 11 14 3 17-1 17-10 16-14 8-11 0-9 2-8 4-6 5-7-4-4-12 0-18Z', colour: 'var(--amber)' },
  wall: { d: 'M-20 6C-12-2-6 8 2 0S14-2 20-7M-20 13C-12 5-6 15 2 7S14 5 20 0', colour: 'var(--ink)' },
  trap: { d: 'M-14-10H14M-14 10H14M-14-10V10M14-10V10M-6 0H6', colour: 'var(--violet)' },
  move: { d: 'M-18 8C-8 8 0 4 12-6M3-9 13-7 11 4', colour: 'var(--ink)' },
  boost: { d: 'M0-12V12M-12 0H12', colour: 'var(--ink)' },
  decoy: { d: 'M-8-8C-4-17 11-14 8-4 7 1 0 1 0 8M0 14V15', colour: 'var(--ink)' },
  steps: { d: 'M-14 10-8 4M-10 14-4 8M-1-1 5-7M3 3 9-3M11-12 16-17M15-8 20-13', colour: 'var(--ink)' },
  fight: { d: 'M-12-12 12 12M12-12-12 12', colour: 'var(--ink)' },
  lost: { d: 'M-12-12 12 12M12-12-12 12', colour: 'var(--them)' },
  operator: { d: 'M-18 4H10L18-1M10 4 6-2H-8M-4 4V10M2 4 4 11M-10-6H2', colour: 'var(--us)' },
  silence: { d: 'M-13 0h.1M0 0h.1M13 0h.1', colour: 'var(--ink)' },
  won: { d: 'M-13 1-4 11 14-11', colour: 'var(--us)' },
}

export function Mark({ kind, ink = 1, size = 1, halo = false }: { kind: string; ink?: number; size?: number; halo?: boolean }) {
  const mark = P[kind] ?? P['fight']!
  return (
    <g transform={size === 1 ? undefined : `scale(${size})`} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={ink}>
      {halo && <path d={mark.d} stroke="#fff" strokeWidth={11} />}
      <path d={mark.d} stroke={mark.colour} strokeWidth={halo ? 4.6 : 4} />
    </g>
  )
}

export function MarkIcon({ kind }: { kind: string }) {
  return (
    <svg className="mark-icon" viewBox="-22 -22 44 44" aria-hidden="true">
      <Mark kind={kind} />
    </svg>
  )
}
