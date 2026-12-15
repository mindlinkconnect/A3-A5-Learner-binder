import type { TooltipProps } from '@mui/material/Tooltip'
import { cn } from './utils'

// Tailwind strings for Headless UI components and plain elements. Colours come from the theme tokens in global.css.
const btn = 'inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-full text-sm font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0'
export const btnPrimary = cn(btn, 'bg-primary text-primary-foreground shadow-sm hover:bg-primary/90')
export const btnOutline = cn(btn, 'border border-border bg-card text-foreground hover:bg-muted')
export const btnGhost = cn(btn, 'text-foreground hover:bg-muted')
export const btnSm = 'h-8 px-3 text-xs'

export const inputCls = 'w-full h-9 px-3 rounded-xl border border-input bg-background/70 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus:outline-none focus:border-ring focus:ring-2 focus:ring-ring/25 disabled:opacity-50 data-invalid:border-destructive'
export const labelCls = 'text-sm font-medium text-foreground'

// Popover/menu panels: Headless UI positions them via `anchor` and animates them via `transition`.
export const panelCls = 'z-50 rounded-2xl border border-border bg-popover p-1 text-popover-foreground shadow-lg outline-none [--anchor-gap:6px] transition duration-150 ease-out data-closed:scale-95 data-closed:opacity-0'
export const menuItemCls = 'flex w-full items-center gap-2 px-2.5 py-1.5 rounded-xl text-left text-xs text-foreground cursor-pointer data-focus:bg-muted data-disabled:opacity-50'
export const menuSepCls = 'my-1 h-px bg-border'

export const checkboxCls = 'group flex size-4 shrink-0 items-center justify-center rounded-[5px] border border-input bg-background cursor-pointer transition-colors data-checked:border-primary data-checked:bg-primary data-indeterminate:border-primary data-indeterminate:bg-primary data-disabled:cursor-not-allowed data-disabled:opacity-50 focus:outline-none data-focus:ring-2 data-focus:ring-ring/40'
export const checkIconCls = 'hidden size-3 text-primary-foreground group-data-checked:block'
export const switchCls = 'group relative inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-input p-0.5 cursor-pointer transition-colors data-checked:bg-primary data-disabled:cursor-not-allowed data-disabled:opacity-50 focus:outline-none data-focus:ring-2 data-focus:ring-ring/40'
export const switchThumbCls = 'size-4 rounded-full bg-background shadow-sm transition-transform group-data-checked:translate-x-4'

export const badgeCls = 'inline-flex h-5 w-fit shrink-0 items-center gap-1 px-2 rounded-full bg-secondary text-xs font-medium whitespace-nowrap text-secondary-foreground'
export const cardCls = 'flex flex-col rounded-2xl border border-border bg-card text-sm text-card-foreground shadow-sm'
export const skeletonCls = 'animate-pulse rounded-xl bg-muted'

export const backdropCls = 'fixed inset-0 bg-black/30 backdrop-blur-sm transition duration-200 data-closed:opacity-0'
export const dialogPanelCls = 'w-full max-w-md rounded-3xl border border-border bg-popover p-6 text-popover-foreground shadow-xl transition duration-200 ease-out data-closed:translate-y-2 data-closed:opacity-0'
export const sheetPanelCls = 'fixed inset-y-0 right-0 flex w-full flex-col border-l border-border bg-popover text-popover-foreground shadow-xl transition duration-300 ease-out data-closed:translate-x-full sm:max-w-md'

// MUI Tooltip, themed from the same tokens so it follows light/dark.
export const tooltipSlotProps: TooltipProps['slotProps'] = {
  tooltip: {
    sx: {
      bgcolor: 'var(--popover)',
      color: 'var(--popover-foreground)',
      border: '1px solid var(--border)',
      borderRadius: '10px',
      backdropFilter: 'blur(20px)',
      boxShadow: 'var(--shadow-md)',
      fontFamily: 'inherit',
      fontSize: 12,
      fontWeight: 500,
    },
  },
}
