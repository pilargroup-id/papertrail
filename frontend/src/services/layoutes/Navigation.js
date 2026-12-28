import {
  LogOutLeft01,
  Users01,
  Settings01,
  Banks,
  UserBank,
  Budgets,
  BudgetType,
  BudgetAccess,
  Permission,
  FileText01,
  CreditCard,
  SwitchHorizontal01,
  Config,
  Tool,
  ExternalLink,
  Filter,
  LayoutDashboard,
} from '../../components/layoute/TemplateIcons.jsx'
import {
  isItStaffUser,
  isProductAssistantManagerUser,
} from '../../components/table/frp/frp-button-access.js'

export const defaultNavigationPath = '/forms'

function normalizeRole(role) {
  return (role ?? '').toString().trim().toUpperCase()
}

// Menu terlihat jika user IT (akses semua menu), tidak dibatasi,
// job_position cocok dengan allowedRoles, atau allowWhen(currentUser) bernilai true.
export function isNavigationItemVisible(item, userRole = '', currentUser = null) {
  if (currentUser && isItStaffUser(currentUser)) {
    return true
  }

  // Menu khusus IT: disembunyikan untuk user biasa.
  if (item.itOnly) {
    return false
  }

  const hasRoleRule = Boolean(item.allowedRoles?.length)
  const hasCustomRule = typeof item.allowWhen === 'function'

  if (!hasRoleRule && !hasCustomRule) {
    return true
  }

  if (hasRoleRule && item.allowedRoles.some((role) => normalizeRole(role) === normalizeRole(userRole))) {
    return true
  }

  return hasCustomRule && Boolean(currentUser) && item.allowWhen(currentUser)
}

// Filter menu secara rekursif; grup yang seluruh child-nya tersembunyi ikut dihilangkan.
export function filterVisibleNavigationItems(items = [], userRole = '', currentUser = null) {
  return items.flatMap((item) => {
    if (!isNavigationItemVisible(item, userRole, currentUser)) return []
    if (!item.children?.length) return [item]

    const children = filterVisibleNavigationItems(item.children, userRole, currentUser)
    return children.length ? [{ ...item, children }] : []
  })
}

export const implementedNavigationPaths = [
  // '/forms',
  '/Master',
  '/frp',
  '/rp',
  '/Rp',
  '/rp-to-frp',
  '/History/Frp',
  '/History/Rp',

  // VENDOR MANAGEMENT
  '/Master/Vendor',
  '/Master/Banks',
  '/Master/VendorBanksAccount',
  
  // BUDGET MANAGEMENT
  '/Master/Budgets',
  '/Master/Budget-type',
  '/Master/Budget-access',
  '/Master/Currencies',

  // DOCUMENT MANAGEMENT
  '/Master/Frp-docs-type',
  '/Master/External-document-types',
  '/Master/Payment-methods',

  // SETTINGS
  '/Master/Rp-destination-departments',
  // '/Master/Rp-checker-rules',
  '/Master/Rp-payment-categories',

  // PERMISSION
  '/Master/permission-modules',
  '/Master/budget-import-permission',

  // LOGS
  '/Logs/Activity',
  '/Logs/Budget',

]

export const primaryNavigationItems = [
  // {
  //   id: 'forms',
  //   label: 'Forms',
  //   href: '/forms',
  //   icon: Users01,
  // },
  {
    id: 'frp',
    label: 'FRP',
    href: '/frp',
    icon: FileText01,
  },
  {
    id: 'rp',
    label: 'RP',
    href: '/Rp',
    icon: CreditCard,
  },
  {
    id: 'rp-to-frp',
    label: 'Convert RP To FRP',
    href: '/rp-to-frp',
    icon: SwitchHorizontal01,
    allowedRoles: ['General Procurement'],
    // Ass. Manager Product: approve FRP hasil convert RP.
    allowWhen: isProductAssistantManagerUser,
  },
  {
    id: 'history',
    label: 'History',
    href: '/History',
    icon: FileText01,
    children: [
      {
        id: 'history-frp',
        label: 'FRP',
        href: '/History/Frp',
        icon: FileText01,
      },
      {
        id: 'history-rp',
        label: 'RP',
        href: '/History/Rp',
        icon: CreditCard,
      },
    ],
  },
  {
    id: 'master',
    label: 'Master',
    href: '/Master',
    icon: Settings01,
    children: [
      {
        id: 'vendor-management',
        label: 'Vendor & Banks',
        icon: Users01,
        children: [
          {
            id: 'vendor',
            label: 'Vendor',
            href: '/Master/Vendor',
            // icon: Users01,
          },
          {
            id: 'vendor-bank',
            label: 'Banks',
            href: '/Master/Banks',
            // icon: Banks,
          },
          {
            id: 'vendor-banks-account',
            label: 'Vendor Banks',
            href: '/Master/VendorBanksAccount',
            // icon: UserBank,
          },
        ],
      },
      {
        id: 'budget-management',
        label: 'Budgets',
        icon: Budgets,
        children: [
          {
            id: 'budgets',
            label: 'Budgets',
            href: '/Master/Budgets',
            // icon: Budgets,
          },
          {
            id: 'budget-type',
            itOnly: true,
            label: 'Budget Type',
            href: '/Master/Budget-type',
            // icon: BudgetType,
          },
          {
            id: 'budget-access',
            itOnly: true,
            label: 'Budget Access',
            href: '/Master/Budget-access',
            // icon: BudgetAccess,
          },
        ],
      },
      {
        id: 'currency-management',
        itOnly: true,
        label: 'Currencies',
        children: [
          {
            id: 'currencies',
            label: 'Currencies',
            href: '/Master/Currencies',
          },
        ],
      },
    ],
  },
    {
    id: 'config-frp',
    itOnly: true,
    label: 'Config',
    href: '/Master',
    icon: Tool,
    children: [
      {
        id: 'frp-docs-type',
        label: 'Doc Types (FRP)',
        href: '/Master/Frp-docs-type',
        icon: FileText01,
      },
      {
        id: 'external-document-types',
        label: 'Doc Types (Ext)',
        href: '/Master/External-document-types',
        icon: ExternalLink,
      },
      {
        id: 'payment-methods',
        label: 'Payment Methods',
        href: '/Master/Payment-methods',
        icon: CreditCard,
      },
      {
        id: 'rp-payment-categories',
        label: 'Categories Payment (Rp)',
        href: '/Master/Rp-payment-categories',
        icon: Filter,
      },
      {
        id: 'rp-destination-departments',
        label: 'Destination Dept (Rp)',
        href: '/Master/Rp-destination-departments',
        icon: SwitchHorizontal01,
      }
    ]
  },
  {
    id: 'permission',
    itOnly: true,
    label: 'Permission',
    href: '/Master',
    icon: Permission,
    children: [
      {
        id: 'permission-modules',
        label: 'Modules',
        href: '/Master/permission-modules',
        icon: LayoutDashboard,
      },
      {
        id: 'budget-import-permission',
        label: 'Budget Import',
        href: '/Master/budget-import-permission',
        icon: Budgets,
      },
    ]
  },
  {
    id: 'logs',
    label: 'Logs',
    href: '/Logs',
    icon: FileText01,
    children: [
      {
        id: 'activity-logs',
        label: 'Activity Logs',
        href: '/Logs/Activity',
        icon: FileText01,
      },
      {
        id: 'budget-logs',
        label: 'Budget Logs',
        href: '/Logs/Budget',
        icon: Budgets,
      },
    ],
  },
]

export const secondaryNavigationItems = [
  {
    id: 'back-pilargroup',
    label: 'Back Pilargroup',
    href: 'https://pilargroup.id/dashboard',
    icon: LogOutLeft01,
    external: true,
  },
]
