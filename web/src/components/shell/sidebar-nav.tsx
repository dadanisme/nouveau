import { Link, type LinkProps } from '@tanstack/react-router';
import { ArrowLeftRight, ChartColumn, type LucideIcon, Tags } from 'lucide-react';

import { copy } from '@/locales';

const NAV_ITEMS: {
  to: LinkProps['to'];
  label: keyof typeof copy.nav;
  icon: LucideIcon;
  exact: boolean;
}[] = [
  { to: '/', label: 'transactions', icon: ArrowLeftRight, exact: true },
  { to: '/categories', label: 'categories', icon: Tags, exact: false },
  { to: '/insights', label: 'insights', icon: ChartColumn, exact: false },
];

export function SidebarNav() {
  return (
    <nav className="flex flex-col gap-0.5">
      {NAV_ITEMS.map(({ to, label, icon: Icon, exact }) => (
        <Link
          key={to}
          to={to}
          activeOptions={{ exact }}
          className="flex h-8 items-center gap-2 rounded-md px-2 font-medium text-sidebar-foreground outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring data-[status=active]:bg-sidebar-accent data-[status=active]:text-sidebar-accent-foreground"
        >
          <Icon className="size-4 shrink-0" />
          {copy.nav[label]}
        </Link>
      ))}
    </nav>
  );
}
