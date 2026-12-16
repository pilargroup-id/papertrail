import { useState } from 'react'
import {
  MDBContainer,
  MDBNavbar,
  MDBNavbarBrand,
  MDBNavbarNav,
  MDBNavbarItem,
  MDBNavbarLink,
  MDBDropdown,
  MDBDropdownToggle,
  MDBDropdownMenu,
  MDBDropdownItem,
} from 'mdb-react-ui-kit'
import OrganizationSwitcher from './OrganizationSwitcher.jsx'
import { ChevronDown, ChevronLeft } from './TemplateIcons.jsx'
import {
  defaultNavigationPath,
  implementedNavigationPaths,
  isNavigationItemVisible,
  primaryNavigationItems,
  secondaryNavigationItems,
} from '../../services/layoutes/Navigation.js'
import {
  getActiveCompanyId,
  getActiveDepartmentId,
  getCompanyOptions,
  getDepartmentOptions,
} from '../../services/organizationContext.js'

import logoPiagam from '../../images/logo-piagam2.svg'
import '../../styles/template-style/TemplateComponents.css'
import '../../styles/template-style/HeaderNavbar.css'

const normalizePath = (path = '') => path.replace(/\/+$/, '').toLowerCase()
const organizationSwitcherId = 'app-navbar-organization-switcher'
const dropdownOptions = {
  modifiers: [
    { name: 'offset', options: { offset: [0, 8] } },
    { name: 'preventOverflow', options: { padding: 16 } },
  ],
}

function Header({
  activePath = '/dashboard',
  userName = '',
  userDepartment = '',
  userRole = '',
  currentUser,
  departmentCompanyMap,
  onSwitchDepartment,
}) {
  const [organizationAnchor, setOrganizationAnchor] = useState(null)
  const [openSections, setOpenSections] = useState({})
  // Department membawa companyId (dari direktori) agar switcher hanya menawarkan
  // department milik company terpilih.
  const departmentOptions = getDepartmentOptions(currentUser, departmentCompanyMap)
  const companyOptions = getCompanyOptions(currentUser)
  const canSwitchCompany = companyOptions.length > 1
  const canSwitchDepartment = departmentOptions.length > 1
  const switcherLabel = [canSwitchCompany && 'Perusahaan', canSwitchDepartment && 'Departemen'].filter(Boolean).join(' / ')
  const switcherTitle = switcherLabel && `Ganti ${switcherLabel.toLowerCase()}`
  const activeDepartmentId = getActiveDepartmentId(currentUser)
  const backMenuItem = secondaryNavigationItems.find((item) => item.id === 'back-pilargroup')
  const visibleItems = primaryNavigationItems.filter((item) =>
    isNavigationItemVisible(item, userRole, currentUser),
  )
  const profileName = userName.trim() || 'Pengguna'
  const profileInitials = profileName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'U'
  const profileTitle = [profileName, userDepartment].filter(Boolean).join(' / ')
  const profileSubtitle = userDepartment || switcherTitle
  const profileContent = (
    <>
      <span className="app-navbar__avatar" aria-hidden="true">{profileInitials}</span>
      <span className="app-navbar__profile-details">
        <strong>{profileName}</strong>
        {profileSubtitle ? <small>{profileSubtitle}</small> : null}
      </span>
    </>
  )

  const navigate = (item) => {
    if (item.external) return window.location.assign(item.href)
    if (!item.href || !implementedNavigationPaths.includes(item.href)) return
    const nextPath = item.href || defaultNavigationPath
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath)
      window.dispatchEvent(new PopStateEvent('popstate'))
    }
  }

  const isCurrentPath = (item) => normalizePath(item.href) === normalizePath(activePath)
  const hasActiveChild = (item) => item.children?.some((child) =>
    child.children?.length ? hasActiveChild(child) : isCurrentPath(child),
  )
  const isItemActive = (item) => hasActiveChild(item) || (
    isCurrentPath(item) && visibleItems.find(isCurrentPath) === item
  )

  const isSectionOpen = (section) => openSections[section.id ?? section.label] ?? hasActiveChild(section)
  const toggleSection = (section) => setOpenSections((current) => ({
    ...current,
    [section.id ?? section.label]: !isSectionOpen(section),
  }))

  const renderDropdownChildren = (children) => children.flatMap((child) => {
    if (child.children?.length) {
      const sectionKey = child.id ?? child.label
      const open = isSectionOpen(child)
      return [
        <MDBDropdownItem
          link
          childTag="button"
          preventCloseOnClick
          className={`app-navbar__accordion-toggle${hasActiveChild(child) ? ' app-navbar__accordion-toggle--active' : ''}`}
          aria-expanded={open}
          key={`section-${sectionKey}`}
          onClick={() => toggleSection(child)}
        >
          <span>{child.label}</span>
          <ChevronDown className="app-navbar__chevron" size={13} />
        </MDBDropdownItem>,
        ...(!open ? [] : child.children.map((grandchild) => (
          <MDBDropdownItem
            link
            childTag="button"
            className={`app-navbar__dropdown-item--nested${isCurrentPath(grandchild) ? ' app-navbar__dropdown-item--current' : ''}`}
            aria-current={isCurrentPath(grandchild) ? 'page' : undefined}
            key={grandchild.id ?? grandchild.label}
            onClick={() => navigate(grandchild)}
          >
            {grandchild.label}
          </MDBDropdownItem>
        ))),
      ]
    }

    return [
      <MDBDropdownItem
        link
        childTag="button"
        className={isCurrentPath(child) ? 'app-navbar__dropdown-item--current' : ''}
        aria-current={isCurrentPath(child) ? 'page' : undefined}
        key={child.id ?? child.label}
        onClick={() => navigate(child)}
      >
        <span>{child.label}</span>
      </MDBDropdownItem>,
    ]
  })

  const renderItems = (navigationItems) => navigationItems.map((item) => {
    const hasChildren = item.children?.length > 0
    const active = isItemActive(item)

    if (!hasChildren) {
      return (
        <MDBNavbarItem key={item.id ?? item.label}>
          <MDBNavbarLink
            tag="button"
            type="button"
            active={active}
            aria-current={active ? 'page' : undefined}
            onClick={() => navigate(item)}
          >
            <span>{item.label}</span>
          </MDBNavbarLink>
        </MDBNavbarItem>
      )
    }

    return (
      <MDBNavbarItem key={item.id ?? item.label}>
        <MDBDropdown animation={false} options={dropdownOptions}>
          <MDBDropdownToggle
            tag="button"
            type="button"
            className={`nav-link${active ? ' active' : ''}`}
            aria-controls={`app-navbar-menu-${item.id}`}
          >
            <span>{item.label}</span>
            <ChevronDown className="app-navbar__chevron" size={13} />
          </MDBDropdownToggle>
          <MDBDropdownMenu id={`app-navbar-menu-${item.id}`} aria-label={item.label}>
            {renderDropdownChildren(item.children)}
          </MDBDropdownMenu>
        </MDBDropdown>
      </MDBNavbarItem>
    )
  })

  return (
    <MDBNavbar light className="app-navbar" aria-label="Navigasi utama">
      <MDBContainer fluid className="app-navbar__container">
        <MDBNavbarBrand tag="span" className="app-navbar__brand">
          <img src={logoPiagam} alt="Logo Piagam" className="app-navbar__logo" />
        </MDBNavbarBrand>

        <div className="app-navbar__navigation">
          <MDBNavbarNav className="app-navbar__nav">
            {renderItems(visibleItems)}
          </MDBNavbarNav>
        </div>

        <div className="app-navbar__actions">
          {switcherTitle ? (
            <button
              type="button"
              className="app-navbar__profile"
              aria-label={`${profileTitle}, ${switcherTitle}`}
              title={`${profileTitle} · ${switcherTitle}`}
              aria-haspopup="dialog"
              aria-expanded={Boolean(organizationAnchor)}
              aria-controls={organizationAnchor ? organizationSwitcherId : undefined}
              onClick={(event) => setOrganizationAnchor(event.currentTarget)}
            >
              {profileContent}
              <ChevronDown className="app-navbar__chevron" size={14} />
            </button>
          ) : (
            <div className="app-navbar__profile" title={profileTitle}>
              {profileContent}
            </div>
          )}

          {backMenuItem ? (
            <div className="app-navbar__return">
              <a
                href={backMenuItem.href}
                className="app-navbar__back-link"
                aria-label={backMenuItem.label}
                title={backMenuItem.label}
              >
                <ChevronLeft size={14} />
                <span className="app-navbar__back-label">PilarGroup</span>
              </a>
            </div>
          ) : null}
        </div>
        {switcherTitle && organizationAnchor ? (
          <OrganizationSwitcher
            id={organizationSwitcherId}
            anchorEl={organizationAnchor}
            title={switcherTitle}
            departmentOptions={departmentOptions}
            companyOptions={companyOptions}
            activeDepartmentId={activeDepartmentId}
            activeCompanyId={getActiveCompanyId(currentUser)}
            onClose={() => setOrganizationAnchor(null)}
            onSwitch={onSwitchDepartment}
          />
        ) : null}
      </MDBContainer>
    </MDBNavbar>
  )
}

export default Header
