import {
  Activity,
  ArrowUpRight,
  BellRing,
  Boxes,
  Building2,
  CreditCard,
  Database,
  FlaskConical,
  Globe,
  Headset,
  KeyRound,
  Layers,
  LayoutDashboard,
  Lock,
  LogIn,
  Mail,
  MapPin,
  Network,
  Radio,
  Route,
  ScrollText,
  Server,
  Settings,
  ShieldCheck,
  Sparkles,
  UserCog,
  Users,
  Webhook,
  type LucideIcon,
} from 'lucide-react'

type Item = [LucideIcon, string, string, string?]

interface Home {
  /** Shown in the header and footer. */
  name: string
  icon: LucideIcon
  badge: string
  title: string
  lead: string
  note: string
  guide: { eyebrow: string; title: string; intro: string; steps: [string, string][] }
  sections: { id: string; eyebrow: string; title: string; items: Item[] }[]
}

// Each group's subdomain gets its own home; cards link only to pages that group has.
const APP: Home = {
  name: 'MCP Server',
  icon: Server,
  badge: 'Your AI-ready workspace',
  title: 'Welcome to your MCP server.',
  lead: 'A secure home for connecting AI clients to the tools, data, and workflows that power your team.',
  note: 'Customers can connect their systems to this server and use its capabilities from their MCP-compatible tools.',
  guide: {
    eyebrow: 'Built for your systems',
    title: 'A central layer for your AI workflows',
    intro: 'Set up the systems, data sources, and functions your organization needs on this MCP server.',
    steps: [
      ['Connect your systems', 'Add your databases and APIs.'],
      ['Choose what AI can use', 'Expose your functions and data as MCP tools.'],
      ['Connect a client', 'Create an API key and point any MCP-compatible tool at this server.'],
    ],
  },
  sections: [
    {
      id: 'capabilities',
      eyebrow: 'What this server provides',
      title: 'MCP capabilities',
      items: [
        [Database, 'Database connections', 'Connect your databases so MCP tools can work with the systems you already use.', '/mcp/instance/database'],
        [Network, 'API connections', 'Bring your APIs into one secure interface for AI-assisted workflows.', '/mcp/instance/api'],
        [Sparkles, 'MCP SDK functions', 'Expose reusable functions from the MCP SDK as tools for your clients.', '/mcp/instance/mcp'],
        [Activity, 'Server metrics', 'Monitor requests, tool usage, health, and operational performance.', '/mcp/instance/monitor'],
        [BellRing, 'Incident events', 'Surface dashboard incidents and send email notifications when attention is needed.'],
      ],
    },
    {
      id: 'integrations',
      eyebrow: 'Integrations',
      title: 'Plug into the rest of your stack',
      items: [
        [Webhook, 'Webhooks', 'Receive calls from any service and inspect every request as it arrives.', '/mcp/instance/webhook'],
        [Radio, 'Event streams', 'Push server-sent events to browsers on any site, with automatic reconnects.', '/mcp/instance/server_side_event'],
        [KeyRound, 'API keys', 'Keys for the SDK or any OpenAI-compatible client, sharing your workspace plan.', '/mcp/instance/api_key'],
        [Boxes, 'Software Development Kit', 'Install the SDK in your apps to report calls and expose functions to MCP.', '/mcp/instance/sdk'],
      ],
    },
    {
      id: 'workspace',
      eyebrow: 'Your workspace',
      title: 'Everything your team needs in one place',
      items: [
        [LayoutDashboard, 'Dashboard', 'Your apps, the API, and your databases at a glance.', '/dashboard'],
        [FlaskConical, 'Playground', 'Chat with your tools live, and mark replies right or wrong to score accuracy.', '/mcp/play_ground'],
        [Users, 'Members', 'See and manage the people who belong to your company.', '/mcp/member'],
        [CreditCard, 'Plans & billing', 'Pick the plan that fits your usage, and upgrade whenever you need more.', '/mcp/plan'],
      ],
    },
  ],
}

const ADMIN: Home = {
  name: 'Admin',
  icon: ShieldCheck,
  badge: 'Admin console',
  title: 'Run your organization.',
  lead: 'Manage the companies, people, access, and sign-in settings that every app on this server shares.',
  note: 'Every app signs in through here and uses the accounts and roles you set.',
  guide: {
    eyebrow: 'Admin checklist',
    title: 'Get your organization ready',
    intro: 'A few steps before your people start signing in.',
    steps: [
      ['Set up your companies', 'Add each company, its departments and locations, and the sites people sign in from.'],
      ['Bring in your team', 'Invite users and give each role exactly the access it needs.'],
      ['Secure sign-in', 'Set the login policy, OAuth providers, and CAPTCHA.'],
    ],
  },
  sections: [
    {
      id: 'organization',
      eyebrow: 'Organization',
      title: 'Shape how your organization is set up',
      items: [
        [Building2, 'Companies', 'Manage the companies on this server.', '/organization/companies'],
        [Globe, 'Sites', 'Give each school or branch its own sign-in link, and approve who joins.', '/organization/sites'],
        [Layers, 'Departments', "Organize each company's people into departments.", '/organization/departments'],
        [MapPin, 'Locations', 'Keep the offices and branches each company works from.', '/organization/locations'],
        [Boxes, 'Tenants', 'Manage tenants and the subdomain each one uses.', '/organization/tenants'],
      ],
    },
    {
      id: 'access',
      eyebrow: 'People & access',
      title: 'Stay in control of who does what',
      items: [
        [Users, 'Users', 'Manage every account across the platform.', '/security/users'],
        [UserCog, 'Roles & permissions', 'Give every role exactly the access it needs.', '/security/roles'],
        [Route, 'Routes', "Manage the pages in each group's navigation.", '/security/routes'],
        [ScrollText, 'Audit logs', 'See who did what, and when.', '/security/audit'],
        [Headset, 'Customer support', 'Handle customer chats directly, or transfer them to a specialist team.', '/security/customer_support'],
      ],
    },
    {
      id: 'settings',
      eyebrow: 'Sign-in & settings',
      title: 'Keep everything running the way you want',
      items: [
        [Settings, 'General', 'Platform defaults: the timezone for new companies and the languages people can use.', '/settings/general'],
        [Lock, 'Login & session policy', 'Lockout after failed tries, session length, self-service sign-up, and two-step sign-in.', '/settings/security'],
        [LogIn, 'OAuth sign-in', 'Let people sign in with Google, Facebook, or GitHub.', '/settings/oauth'],
        [ShieldCheck, 'CAPTCHA', 'Keep bots out of sign-in and sign-up.', '/settings/captcha'],
        [Mail, 'Email providers', 'Configure how notifications and invitations are sent.', '/settings/email'],
        [CreditCard, 'Payment gateways', 'Connect PayMongo, Stripe, Maya, and other ways to take payments.', '/settings/integrations'],
      ],
    },
  ],
}

const HOMES: Record<string, Home> = { app: APP, admin: ADMIN }

function Section({
  eyebrow,
  title,
  children,
  id,
}: {
  eyebrow: string
  title: string
  children: React.ReactNode
  id?: string
}) {
  return (
    <section id={id} className="rounded-2xl border border-border bg-card p-5 shadow-2xl shadow-black/10 backdrop-blur-sm sm:p-6">
      <p className="mb-3 text-[11px] font-semibold text-muted-foreground">{eyebrow}</p>
      <h2 className="mb-5 text-lg font-semibold tracking-tight text-foreground">{title}</h2>
      {children}
    </section>
  )
}

function Card({ item: [Icon, title, description, href] }: { item: Item }) {
  const body = (
    <>
      <div className="flex items-start justify-between">
        <Icon className="size-4 text-primary" aria-hidden="true" />
        {href && <ArrowUpRight className="size-3.5 text-muted-foreground transition-colors group-hover:text-primary" aria-hidden="true" />}
      </div>
      <p className="mt-4 text-sm font-medium text-foreground">{title}</p>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p>
    </>
  )
  const cls = 'group block rounded-xl border border-border bg-card p-4'
  return href
    ? <a href={href} className={`${cls} transition-colors hover:border-primary/30 hover:bg-muted`}>{body}</a>
    : <div className={cls}>{body}</div>
}

export function GlobalDashboard({ subdomain = '' }: { subdomain?: string }) {
  // ponytail: a group without its own entry (or the root domain) falls back to the app home; add one to HOMES per new group.
  const home = HOMES[subdomain] ?? APP
  return (
    <main className="relative min-h-0 flex-1 overflow-y-auto bg-background text-foreground">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_0%,rgba(99,102,241,0.18),transparent_34%),radial-gradient(circle_at_85%_20%,rgba(56,189,248,0.10),transparent_28%)]" />
      <div className="relative w-full px-5 py-8 sm:px-8 sm:py-10 lg:px-12">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
              <home.icon className="size-5" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold tracking-wide text-foreground">{home.name}</span>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-success/20 bg-success/10 px-3 py-1.5 text-xs font-medium text-success">
            <span className="size-1.5 rounded-full bg-success shadow-[0_0_10px_currentColor]" aria-hidden="true" />
            Operational
          </div>
        </header>

        <div id="top" className="grid gap-12 pb-14 pt-14 lg:grid-cols-[1.15fr_0.85fr] lg:items-end lg:pt-20">
          <div>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary">
              <Sparkles className="size-3.5" aria-hidden="true" />
              {home.badge}
            </div>
            <h1 className="max-w-3xl text-5xl font-semibold leading-[1.02] tracking-[-0.055em] text-foreground sm:text-7xl">
              {home.title}
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">{home.lead}</p>
            <p className="mt-8 max-w-xl border-l border-primary/30 pl-4 text-sm leading-6 text-muted-foreground">{home.note}</p>
          </div>

          <Section eyebrow={home.guide.eyebrow} title={home.guide.title}>
            <p className="text-sm leading-6 text-muted-foreground">{home.guide.intro}</p>
            <ol className="mt-5 flex flex-col gap-4">
              {home.guide.steps.map(([title, description], i) => (
                <li key={title} className="flex gap-3">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-primary/20 bg-primary/10 text-xs font-semibold text-primary">{i + 1}</span>
                  <div>
                    <p className="text-sm font-medium text-foreground">{title}</p>
                    <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{description}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Section>
        </div>

        <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {home.sections.map((s) => (
            <Section key={s.id} id={s.id} eyebrow={s.eyebrow} title={s.title}>
              <div className="grid gap-3 sm:grid-cols-2">
                {s.items.map((item) => <Card key={item[1]} item={item} />)}
              </div>
            </Section>
          ))}
        </div>

        <footer id="activity" className="flex flex-col gap-3 py-10 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <span>{home.name} · Ready when you are.</span>
          <span className="flex items-center gap-2"><span className="size-1.5 rounded-full bg-success" aria-hidden="true" /> All systems operational</span>
        </footer>
      </div>
    </main>
  )
}

export const dynamic = 'force-static'
