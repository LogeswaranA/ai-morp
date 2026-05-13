export type NavItem = {
  id: string
  href: string
  label: string
  icon: string
  num?: string | null
  kbd?: string
}

// Side-rail navigation. The optional `num` shown next to each item is
// supplied at render time from /v1/dashboard counts so the rail always
// reflects the live graph (see SideRail.tsx).
export const NAV: NavItem[] = [
  { id: 'dashboard',     href: '/',                label: 'Dashboard',     icon: 'dash' },
  { id: 'repos',         href: '/repos',           label: 'Repositories',  icon: 'fork' },
  { id: 'graph',         href: '/graph',           label: 'Graph',         icon: 'graph' },
  { id: 'search',        href: '/search',          label: 'Search',        icon: 'search', kbd: '⌘K' },
  { id: 'communities',   href: '/communities',     label: 'Communities',   icon: 'users' },
  { id: 'processes',     href: '/processes',       label: 'Processes',     icon: 'route' },
  { id: 'contracts',     href: '/contracts',       label: 'Contracts',     icon: 'plug' },
  { id: 'services',      href: '/services',        label: 'Services',      icon: 'service' },
  { id: 'investigations',href: '/investigations',  label: 'Investigations',icon: 'flask' },
  { id: 'caveats',       href: '/caveats',         label: 'Caveats',       icon: 'warn' },
  { id: 'guards',        href: '/guards',          label: 'Guards',        icon: 'beaker' },
  { id: 'chat',          href: '/chat',            label: 'Chat',          icon: 'chat',   kbd: 'G A' },
]

export const PAGE_CRUMBS: Record<string, { label: string; href?: string }[]> = {
  dashboard:      [{ label: 'Morpheus', href: '/' }, { label: 'Dashboard' }],
  graph:          [{ label: 'Morpheus', href: '/' }, { label: 'Graph' }],
  search:         [{ label: 'Morpheus', href: '/' }, { label: 'Search' }],
  communities:    [{ label: 'Morpheus', href: '/' }, { label: 'Communities' }],
  processes:      [{ label: 'Morpheus', href: '/' }, { label: 'Processes' }],
  contracts:      [{ label: 'Morpheus', href: '/' }, { label: 'Contracts' }],
  services:       [{ label: 'Morpheus', href: '/' }, { label: 'Services' }],
  investigations: [{ label: 'Morpheus', href: '/' }, { label: 'Investigations' }, { label: 'Email ingest 500s' }],
  caveats:        [{ label: 'Morpheus', href: '/' }, { label: 'Caveats' }],
  guards:         [{ label: 'Morpheus', href: '/' }, { label: 'Guards' }],
  chat:           [{ label: 'Morpheus', href: '/' }, { label: 'Chat' }],
  symbol:         [{ label: 'Morpheus', href: '/' }, { label: 'Symbol' }],
}
