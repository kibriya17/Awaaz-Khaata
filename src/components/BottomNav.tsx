import { NavLink } from 'react-router-dom'
import {
  BoxIcon,
  ChartIcon,
  HomeIcon,
  SettingsIcon,
  UsersIcon,
} from './Icons'
import { useI18n } from '../hooks/useI18n'
import type { TKey } from '../i18n'

interface NavItem {
  to: string
  key: TKey
  Icon: (props: { className?: string }) => JSX.Element
}

const items: NavItem[] = [
  { to: '/', key: 'navHome', Icon: HomeIcon },
  { to: '/customers', key: 'navCustomers', Icon: UsersIcon },
  { to: '/products', key: 'navProducts', Icon: BoxIcon },
  { to: '/reports', key: 'navReports', Icon: ChartIcon },
  { to: '/settings', key: 'navSettings', Icon: SettingsIcon },
]

/** Persistent bottom navigation (min 48px targets, aria-current via NavLink). */
export default function BottomNav() {
  const { t } = useI18n()

  return (
    <nav
      aria-label={t('appName')}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur
        dark:border-slate-800 dark:bg-slate-900/95"
    >
      <ul className="safe-bottom mx-auto flex w-full max-w-md items-stretch justify-between px-1 pt-1">
        {items.map(({ to, key, Icon }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                [
                  'flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-2xl px-1 py-1 text-[11px] font-semibold transition',
                  isActive
                    ? 'bg-primary-50 text-primary-700 dark:bg-primary-900/25 dark:text-primary-300'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200',
                ].join(' ')
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className={isActive ? 'h-6 w-6' : 'h-6 w-6 opacity-80'} />
                  <span className="leading-none">{t(key)}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
