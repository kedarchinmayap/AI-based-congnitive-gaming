import {
  ChartNoAxesCombined,
  Gamepad2,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Settings as SettingsIcon,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/useAuth'
import { useI18n } from '../../i18n'
import { Avatar } from '../ui/Avatar'
import { BackendStatus } from './BackendStatus'
import { Logo } from './Logo'

interface NavItem {
  to: string
  label: string
  icon: LucideIcon
}

function navLinkClass({ isActive }: { isActive: boolean }): string {
  return [
    'flex min-h-13 items-center gap-3 rounded-xl px-4 text-lg font-semibold transition-colors',
    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600',
    isActive
      ? 'bg-teal-50 text-teal-800'
      : 'text-slate-600 hover:bg-sky-50 hover:text-sky-900',
  ].join(' ')
}

export function AppLayout() {
  const { t } = useI18n()
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const { session, logout } = useAuth()
  const navigate = useNavigate()
  const fullName = session?.profile.full_name ?? t('profile.fallbackName')
  const initials = fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')

  // Logical spacing/inset utilities (ms-*, start-*) mirror automatically in RTL.
  const navItems: NavItem[] = [
    { to: '/dashboard', label: t('nav.dashboard'), icon: LayoutDashboard },
    { to: '/games', label: t('nav.games'), icon: Gamepad2 },
    { to: '/progress', label: t('nav.progress'), icon: ChartNoAxesCombined },
    { to: '/profile', label: t('nav.profile'), icon: UserRound },
    { to: '/settings', label: t('nav.settings'), icon: SettingsIcon },
  ]

  async function handleSignOut() {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen bg-sky-50/60 text-slate-800">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:font-semibold focus:text-teal-800 focus:shadow-lg"
      >
        {t('nav.skip')}
      </a>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-72 flex-col border-e border-sky-100 bg-white px-5 py-7 lg:flex">
        <div className="px-2">
          <Logo />
        </div>

        <nav aria-label={t('nav.main')} className="mt-10 flex flex-col gap-2">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={navLinkClass}>
              <Icon className="size-6 shrink-0" aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto rounded-2xl bg-sky-50 p-4">
          <div className="flex items-center gap-2 text-sky-900">
            <LifeBuoy className="size-5" aria-hidden="true" />
            <p className="font-semibold">{t('nav.needHelp')}</p>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">{t('nav.helpText')}</p>
        </div>

        <div className="mt-5 flex items-center gap-3 border-t border-sky-100 pt-5">
          <Avatar initials={initials} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-slate-900">{fullName}</p>
            <p className="truncate text-sm text-slate-500">{t('nav.patient')}</p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            aria-label={t('nav.signOut')}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-sky-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
          >
            <LogOut className="size-5" aria-hidden="true" />
          </button>
        </div>
      </aside>

      {/* Top bar */}
      <header className="sticky top-0 z-20 flex min-h-18 w-full items-center gap-3 border-b border-sky-100 bg-white/95 px-4 backdrop-blur sm:px-6 lg:ms-72 lg:w-[calc(100%-18rem)] lg:px-10">
        <button
          type="button"
          onClick={() => setMobileNavOpen((open) => !open)}
          aria-label={mobileNavOpen ? t('nav.closeMenu') : t('nav.openMenu')}
          aria-expanded={mobileNavOpen}
          className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl border-2 border-sky-100 text-sky-900 hover:bg-sky-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 lg:hidden"
        >
          {mobileNavOpen ? (
            <X className="size-6" aria-hidden="true" />
          ) : (
            <Menu className="size-6" aria-hidden="true" />
          )}
        </button>

        <div className="lg:hidden">
          <Logo compact />
        </div>

        <div className="ms-auto flex items-center gap-3">
          <BackendStatus />
          <div className="hidden sm:block">
            <Avatar initials={initials} />
          </div>
        </div>
      </header>

      {/* Mobile navigation drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            aria-label={t('nav.closeMenu')}
            onClick={() => setMobileNavOpen(false)}
            className="absolute inset-0 h-full w-full bg-slate-900/30"
          />
          <nav
            aria-label={t('nav.mobile')}
            className="absolute inset-x-0 top-18 mx-3 rounded-2xl border border-sky-100 bg-white p-4 shadow-xl"
          >
            <div className="flex flex-col gap-2">
              {navItems.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={navLinkClass}
                  onClick={() => setMobileNavOpen(false)}
                >
                  <Icon className="size-6 shrink-0" aria-hidden="true" />
                  {label}
                </NavLink>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false)
                void handleSignOut()
              }}
              className="mt-4 flex min-h-12 items-center justify-center rounded-xl border-2 border-sky-100 px-4 text-base font-semibold text-slate-600 hover:bg-sky-50"
            >
              {t('nav.signOut')}
            </button>
          </nav>
        </div>
      )}

      <main
        id="main-content"
        className="w-full overflow-x-hidden px-4 pb-28 pt-8 sm:px-6 lg:ms-72 lg:w-[calc(100%-18rem)] lg:px-10 lg:pb-12"
      >
        <div className="mx-auto max-w-6xl">
          <Outlet />
        </div>
      </main>

      {/* Mobile bottom navigation */}
      <nav
        aria-label={t('nav.quick')}
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-sky-100 bg-white/95 px-1 pb-2 pt-2 backdrop-blur lg:hidden"
      >
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              [
                'flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl text-sm font-semibold',
                'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600',
                isActive ? 'bg-teal-50 text-teal-800' : 'text-slate-500',
              ].join(' ')
            }
          >
            <Icon className="size-6" aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
