import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
// lucide.dev shows kebab-case ("layout-dashboard"); lucide-react exports PascalCase ("LayoutDashboard").
export const lucideName = (name: string) =>
  name.split(/[-_\s]+/).filter(Boolean).map(s => s[0].toUpperCase() + s.slice(1)).join("")// Rows of a parent_id tree in display order (each parent followed by its children), with their depth.
// A row whose parent is missing shows at the top level.
export function treeOrder<T extends { id: string; parent_id?: string | null }>(rows: T[]): (T & { depth: number })[] {
  const ids = new Set(rows.map(r => r.id))
  const kids = new Map<string | null, T[]>()
  for (const r of rows) {
    const p = r.parent_id && ids.has(r.parent_id) ? r.parent_id : null
    kids.set(p, [...(kids.get(p) ?? []), r])
  }
  const out: (T & { depth: number })[] = []
  const walk = (p: string | null, depth: number) => kids.get(p)?.forEach(r => { out.push({ ...r, depth }); walk(r.id, depth + 1) })
  walk(null, 0)
  return out
}
