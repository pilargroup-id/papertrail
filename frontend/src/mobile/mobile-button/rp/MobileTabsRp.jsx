import {
  RP_MOBILE_DEFAULT_STATUS,
  RP_VIEW_ACTIVE,
  getRpStatusTabsForView,
} from './mobileTabsRpConfig.js'

function MobileTabsRp({
  activeStatus = RP_MOBILE_DEFAULT_STATUS,
  currentUser,
  onStatusChange,
  view = RP_VIEW_ACTIVE,
} = {}) {
  const tabs = getRpStatusTabsForView(view).filter(
    (tab) => tab.id !== 'PENDING_DESTINATION_CHECKER' || Boolean(currentUser),
  )
  const activeTabId = tabs.some((tab) => tab.id === activeStatus)
    ? activeStatus
    : RP_MOBILE_DEFAULT_STATUS

  return {
    tabs,
    activeTabId,
    onTabChange: onStatusChange,
    ariaLabel: 'Filter status RP',
    variant: 'dropdown',
  }
}

export default MobileTabsRp
