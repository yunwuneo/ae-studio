import type { Project } from '@shared/types'
import { INPUT } from './constants'
import { projectZones } from './libraryModel'

export function ProjectZoneSelect({ project, value, onChange, disabled }: {
  project: Project
  value: string
  onChange: (zone: string) => void
  disabled?: boolean
}) {
  const zones = projectZones(project)
  if (!zones.length) return null
  return (
    <select className={`${INPUT} w-full`} aria-label="目标空间分区" value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
      <option value="">不指定空间分区</option>
      {zones.map(({ id, name }) => <option key={id} value={name}>{name}</option>)}
    </select>
  )
}
