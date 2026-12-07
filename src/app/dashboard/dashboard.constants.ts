export interface DashPref {
  stats: boolean;
  graphs: boolean;
  recTrans: boolean;
  upTrans: boolean;
  cliSum: boolean;
  topEar: boolean;
  tips: boolean;
  leaseBoard: boolean;
}

export const DEFAULT_DASH_PREF: Readonly<DashPref> = {
  stats: true,
  graphs: true,
  recTrans: true,
  upTrans: true,
  cliSum: true,
  topEar: true,
  tips: true,
  leaseBoard: true,
};

export const CUSTOMIZE_SECTIONS: ReadonlyArray<{
  key: keyof DashPref;
  label: string;
}> = [
  { key: 'tips', label: 'Tips' },
  { key: 'stats', label: 'Stats' },
  { key: 'graphs', label: 'Graphs' },
  { key: 'topEar', label: 'Earners' },
  { key: 'upTrans', label: 'Upcoming' },
  { key: 'recTrans', label: 'Recent' },
  { key: 'cliSum', label: 'Summary' },
  { key: 'leaseBoard', label: 'Leases' },
];

export const CHART_TABS: ReadonlyArray<{
  label: string;
  icon: string;
  ariaLabel: string;
}> = [
  {
    label: 'Cash Flow',
    icon: 'trending-up-sharp',
    ariaLabel: 'Cash flow trends chart',
  },
  {
    label: 'Mix',
    icon: 'pie-chart-sharp',
    ariaLabel: 'Portfolio composition chart',
  },
  {
    label: 'Rates',
    icon: 'bar-chart-sharp',
    ariaLabel: 'Interest rate distribution chart',
  },
  {
    label: 'Top Clients',
    icon: 'people-sharp',
    ariaLabel: 'Top clients by principal chart',
  },
];

export const CHART_GROUPS: ReadonlyArray<{
  startIndex: number;
  icons: readonly [string, string];
  ariaLabel: string;
}> = [
  {
    startIndex: 0,
    icons: ['trending-up-sharp', 'pie-chart-sharp'],
    ariaLabel: 'Show cash flow trends and portfolio composition charts',
  },
  {
    startIndex: 2,
    icons: ['bar-chart-sharp', 'people-sharp'],
    ariaLabel: 'Show interest rate distribution and top clients charts',
  },
];

export const OPERATION_BADGE_MAP: Readonly<
  Record<string, { label: string; badgeClass: string }>
> = {
  new: {
    label: '+ New',
    badgeClass: 'bg-success-subtle text-success-emphasis',
  },
  'bulk new': {
    label: '+ Bulk New',
    badgeClass: 'bg-success-subtle text-success-emphasis',
  },
  delete: {
    label: '− Del',
    badgeClass: 'bg-danger-subtle text-danger-emphasis',
  },
  'bulk delete': {
    label: '− Bulk Del',
    badgeClass: 'bg-danger-subtle text-danger-emphasis',
  },
  edit: {
    label: '✎ Edit',
    badgeClass: 'bg-warning-subtle text-warning-emphasis',
  },
  'edit - approve': {
    label: '✓ Appr',
    badgeClass: 'bg-primary-subtle text-primary-emphasis',
  },
  'bulk approve': {
    label: '✓ Bulk Appr',
    badgeClass: 'bg-primary-subtle text-primary-emphasis',
  },
};
