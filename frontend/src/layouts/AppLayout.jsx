import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import useMediaQuery from '@mui/material/useMediaQuery'

import Header from '../components/layoute/Header.jsx'
import { pageDetails } from '../dummy/pageDetails.js'
import createMobileFrpHeaderTabs from '../mobile/mobile-button/frp/MobileTabsFrp.jsx'
import { FRP_MOBILE_STATUS_ALL } from '../mobile/mobile-button/frp/mobileTabsFrpConfig.js'
import createMobileRpHeaderTabs from '../mobile/mobile-button/rp/MobileTabsRp.jsx'
import { RP_MOBILE_DEFAULT_STATUS } from '../mobile/mobile-button/rp/mobileTabsRpConfig.js'
import BottomNavMobile from '../mobile/layoutes-mobile/BottomNavMobile.jsx'
import HeaderMobile from '../mobile/layoutes-mobile/HeaderMobile.jsx'
import api from '../services/api.js'
import { redirectToCentralLogin } from '../services/authRedirect.js'
import {
  getConsistentOrganization,
  loadDepartmentCompanyMap,
} from '../services/organizationContext.js'

const defaultActivePage = {
  title: 'Page1',
  eyebrow: 'Master Data',
  value: '0',
  detail: 'Halaman default.',
}

function extractAuthUser(authResponse) {
  return authResponse?.data?.data ?? authResponse?.data ?? authResponse?.result ?? authResponse ?? {}
}

// Terapkan context company/department lalu pastikan backend benar-benar memakainya.
async function applyOrganizationContext(user, { departmentId = '', companyId = '' }) {
  const organizationContext = { userId: String(user?.id ?? ''), departmentId, companyId }
  const authUser = extractAuthUser(await api.auth.me({ organizationContext }))

  if (
    String(authUser.id) !== organizationContext.userId ||
    (departmentId && String(authUser.class_department_id ?? authUser.department_id) !== departmentId) ||
    (companyId && String(authUser.company_id) !== companyId)
  ) {
    throw new Error('Pilihan departemen atau perusahaan tidak dapat diterapkan.')
  }

  api.auth.setOrganizationContext(organizationContext)

  return authUser
}

function extractAuthProfile(authData) {
  return {
    userName:
      authData.fullName ??
      authData.full_name ??
      authData.name ??
      authData.userName ??
      authData.username ??
      '',
    userDepartment: authData.context_department_name?.trim() || authData.department?.trim() || '',
    userRole:
      authData.job_position ??
      authData.jobPosition ??
      authData.role ??
      authData.userRole ??
      '',
  }
}

function AppLayout({
  activePage,
  activePath,
  children,
  isSearchTable = false,
  searchQuery: controlledSearchQuery,
  onRefresh,
  onSearchChange,
}) {
  const location = useLocation()
  const isMobileViewport = useMediaQuery('(max-width:768px)')
  const [internalSearchQuery, setInternalSearchQuery] = useState('')
  const [mobileFrpStatusFilter, setMobileFrpStatusFilter] = useState(FRP_MOBILE_STATUS_ALL)
  const [mobileRpStatusFilter, setMobileRpStatusFilter] = useState(RP_MOBILE_DEFAULT_STATUS)
  const [isMobileHeaderHidden, setIsMobileHeaderHidden] = useState(false)
  const [lastUpdated, setLastUpdated] = useState(() => new Date())
  const [currentUser, setCurrentUser] = useState(null)
  const [departmentCompanyMap, setDepartmentCompanyMap] = useState(() => new Map())
  const [isAuthLoading, setIsAuthLoading] = useState(true)
  const [isRedirectingToLogin, setIsRedirectingToLogin] = useState(false)

  const authProfile = extractAuthProfile(currentUser ?? {})
  const resolvedActivePath = activePath ?? location.pathname
  const resolvedActivePage = pageDetails[resolvedActivePath] ?? activePage ?? defaultActivePage
  const resolvedPageTitle = resolvedActivePage.title ?? defaultActivePage.title
  const searchQuery = controlledSearchQuery ?? internalSearchQuery
  const handleSearchChange = onSearchChange ?? setInternalSearchQuery
  const handleRefresh = onRefresh ?? (() => setLastUpdated(new Date()))

  const shellClassName = [
    'dashboard-shell',
  ]
    .filter(Boolean)
    .join(' ')

  const isMyTicketsPage = resolvedActivePath === '/MyTickets'
  const normalizedActivePath = resolvedActivePath.toLowerCase()
  const isFrpHistoryPage = normalizedActivePath === '/history/frp'
  const isRpHistoryPage = normalizedActivePath === '/history/rp'
  const isRpPage = normalizedActivePath === '/rp' || isRpHistoryPage
  const isFrpTableCardPage =
    normalizedActivePath === '/frp' ||
    isFrpHistoryPage ||
    isRpPage ||
    normalizedActivePath === '/rp-to-frp'
  const mobileHeaderTabs = isFrpHistoryPage
    ? createMobileFrpHeaderTabs({
        activeStatus: mobileFrpStatusFilter,
        onStatusChange: setMobileFrpStatusFilter,
      })
    : isRpPage
      ? createMobileRpHeaderTabs({
          activeStatus: mobileRpStatusFilter,
          currentUser,
          onStatusChange: setMobileRpStatusFilter,
          view: isRpHistoryPage ? 'history' : 'active',
        })
    : undefined
  const searchProps = {
    value: searchQuery,
    placeholder: isSearchTable ? 'Cari data table...' : 'Search Data...',
    ariaLabel: isSearchTable ? 'Cari data table' : 'Search legal tickets',
    onChange: (event) => handleSearchChange(event.target.value),
  }

  const handleSwitchDepartment = async ({ departmentId, companyId }) => {
    const authUser = await applyOrganizationContext(currentUser, { departmentId, companyId })

    setCurrentUser(authUser)
  }

  useEffect(() => {
    const controller = new AbortController()

    const loadAuthProfile = async () => {
      try {
        const options = { signal: controller.signal }
        const authResponse = await api.auth.me(options).catch((error) => {
          if (error.data?.code !== 'INVALID_ORGANIZATION_CONTEXT' || controller.signal.aborted) {
            throw error
          }

          api.auth.setOrganizationContext(null)
          return api.auth.me(options)
        })
        let authUser = extractAuthUser(authResponse)
        const departmentCompanyMap = await loadDepartmentCompanyMap()

        if (controller.signal.aborted) {
          return
        }

        setDepartmentCompanyMap(departmentCompanyMap)

        // Cegah context company/department yang tidak berpasangan (mis. company PNM +
        // department Kato milik KPI), termasuk dari default primary atau context lama.
        const consistentOrganization = getConsistentOrganization(authUser, departmentCompanyMap)

        if (consistentOrganization) {
          authUser = await applyOrganizationContext(authUser, consistentOrganization).catch(
            () => authUser,
          )
        }

        if (controller.signal.aborted) {
          return
        }

        setCurrentUser(authUser)
      } catch (error) {
        if (error.name === 'AbortError') {
          return
        }

        // The backend may still authenticate via its own fallback (e.g. dev
        // auto-login) even when no token is present client-side, so only a
        // real 401 from the auth check counts as "not logged in".
        if (error.status === 401) {
          setIsRedirectingToLogin(true)
          redirectToCentralLogin()
          return
        }

        setCurrentUser(null)
      } finally {
        if (!controller.signal.aborted) {
          setIsAuthLoading(false)
        }
      }
    }

    loadAuthProfile()

    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!isFrpHistoryPage) {
      setMobileFrpStatusFilter(FRP_MOBILE_STATUS_ALL)
    }
  }, [isFrpHistoryPage])

  if (isRedirectingToLogin) {
    return null
  }

  return (
    <div className={shellClassName}>
      <div className="dashboard-stage">
        <div className="dashboard-header-desktop">
          <Header
            title="Papertrail"
            activePath={resolvedActivePath}
            userName={authProfile.userName}
            userDepartment={authProfile.userDepartment}
            userRole={authProfile.userRole}
            currentUser={currentUser}
            departmentCompanyMap={departmentCompanyMap}
            onSwitchDepartment={handleSwitchDepartment}
          />
        </div>

        {!isMobileHeaderHidden ? (
          <HeaderMobile
            breadcrumb={[
              { label: 'Papertrail', href: '#' },
              { label: resolvedPageTitle, href: '#', active: true },
            ]}
            notificationProps={{
              ariaLabel: 'Filter',
              modalTitle: 'Filter',
            }}
            onRefresh={handleRefresh}
            headerTabs={mobileHeaderTabs}
          />
        ) : null}

        <main className={`dashboard-main${isMyTicketsPage ? ' dashboard-main--mytickets' : ''}`}>
          <div
            className={`dashboard-content${
              isMyTicketsPage
                ? ' dashboard-content--mytickets'
                : isFrpTableCardPage
                  ? ' dashboard-content--frp'
                  : ''
            }`}
          >
            {children ?? (
              <Outlet
                context={{
                  activePage: resolvedActivePage,
                  activePath: resolvedActivePath,
                  lastUpdated,
                  searchQuery,
                  currentUser,
                  isAuthLoading,
                  // Ganti company/department aktif (sama dengan switcher di header).
                  switchOrganization: handleSwitchDepartment,
                  mobileFrpStatusFilter,
                  mobileRpStatusFilter,
                  setMobileRpStatusFilter,
                  setMobileHeaderHidden: setIsMobileHeaderHidden,
                  searchProps,
                  onDataChange: handleRefresh,
                }}
              />
            )}
          </div>
        </main>

        {isMobileViewport && !isMobileHeaderHidden ? (
          <BottomNavMobile
            activePath={resolvedActivePath}
            userRole={authProfile.userRole}
            currentUser={currentUser}
          />
        ) : null}
      </div>
    </div>
  )
}

export default AppLayout
