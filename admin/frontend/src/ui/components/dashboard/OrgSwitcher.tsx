import { useEffect } from 'react';
import { Building2, Check, ChevronsUpDown } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import { panelCls } from '../../lib/ui';
import { useOrgStore } from '../../store/useOrgStore';
import { useAuthStore } from '../../store/useAuthStore';
import { api } from '../../lib/api';
import { cn } from '../../lib/utils';
interface Company { id: string; name: string; base_currency: string; kind: 'company' | 'individual' }
const gql = (query: string, variables?: any) =>
    api.post('/graphql', { query, variables }).then((r) => {
        if (r.data.errors) throw new Error(r.data.errors[0]?.message);
        return r.data.data;
    });
export function OrgSwitcher() {
    const { token } = useAuthStore();
    const { company, setCompany } = useOrgStore();
    const { data: companies } = useQuery<Company[]>({
        queryKey: ['org-companies'],
        enabled: !!token,
        queryFn: () => gql(`{ orgCompanies { id name base_currency kind } }`).then((d) => d.orgCompanies),
    });
    // Only the user's own companies are listed; none (e.g. a platform admin) = no switcher.
    const hidden = companies?.length === 0;
    useEffect(() => {
        if (!companies) return;
        if (hidden) { if (company) setCompany(null); return; }
        const match = companies.find((c) => c.id === company?.id) ?? companies[0];
        if (match.id !== company?.id || match.kind !== company?.kind) setCompany(match);
    }, [companies, company, setCompany, hidden]);
    const switchCompany = (c: Company) => {
        setCompany(c);
        setTimeout(() => window.location.reload(), 50);
    };
    if (hidden) return null;
    const label = company?.name ?? 'Select company';
    return (
        <Popover>
            <PopoverButton className="flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border bg-transparent text-muted-foreground hover:text-foreground hover:bg-muted/60 text-sm font-medium transition-colors">
                <Building2 className="w-3.5 h-3.5 shrink-0 text-primary" />
                <span className="hidden sm:inline text-xs max-w-[140px] truncate">{label}</span>
                <ChevronsUpDown className="w-3 h-3 shrink-0 opacity-60" />
            </PopoverButton>
            <PopoverPanel transition anchor="bottom end" className={cn(panelCls, 'w-64')}>
                <p className="px-2 py-1.5 text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                    <Building2 className="w-3 h-3" /> Company
                </p>
                {(companies ?? []).map((c) => (
                    <button key={c.id} onClick={() => switchCompany(c)}
                        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent transition-colors">
                        <Check className={cn('w-3.5 h-3.5 shrink-0 text-primary', company?.id === c.id ? 'opacity-100' : 'opacity-0')} />
                        <span className="flex-1 text-left truncate">{c.name}</span>
                        <span className="text-[10px] font-mono text-muted-foreground">{c.base_currency}</span>
                    </button>
                ))}
                <div className="my-1 h-px bg-border" />
                <a href="/organization/companies" className="block px-2 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-accent rounded-md transition-colors">
                    Manage organization →
                </a>
            </PopoverPanel>
        </Popover>
    );
}
