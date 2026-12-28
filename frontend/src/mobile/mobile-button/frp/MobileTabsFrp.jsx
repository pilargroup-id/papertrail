import { FRP_MOBILE_STATUS_ALL, frpMobileStatusTabs } from './mobileTabsFrpConfig.js'

function MobileCreateFrp({
  activeStatus = FRP_MOBILE_STATUS_ALL,
  onStatusChange,
} = {}) {
  return {
    tabs: frpMobileStatusTabs,
    activeTabId: activeStatus,
    onTabChange: onStatusChange,
    ariaLabel: 'Filter status FRP',
    variant: 'dropdown',
  }
}

export default MobileCreateFrp
