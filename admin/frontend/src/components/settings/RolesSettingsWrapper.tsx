import { useState } from 'react';
import { RolesSettings } from './RolesSettings';
import { cn } from '@tracker/ui/lib/utils.ts';
type Scope = 'security' | 'profile';
export function RolesSettingsWrapper() {
  const [scope, setScope] = useState<Scope>('security');
  return (
    <div className="h-full flex flex-col min-h-0">
      {}
      <div className="shrink-0 flex items-center gap-1 px-4 pt-3 pb-0 border-b border-border bg-card/30">
        <span className="text-xs text-muted-foreground mr-2 font-medium">Scope:</span>
        {(['security', 'profile'] as Scope[]).map(s => (
          <button
            key={s}
            onClick={() => setScope(s)}
            className={cn(
              'px-4 py-2 text-xs font-medium transition-colors border-b-2 -mb-px capitalize',
              scope === s
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground hover:border-border',
            )}
          >
            {s}
          </button>
        ))}
      </div>
      <div className="flex-1 min-h-0">
        <RolesSettings key={scope} scope={scope} />
      </div>
    </div>
  );
}