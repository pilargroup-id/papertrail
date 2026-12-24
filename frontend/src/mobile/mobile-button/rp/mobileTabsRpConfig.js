export const RP_MOBILE_STATUS_ALL = 'ALL'
export const RP_MOBILE_DEFAULT_STATUS = RP_MOBILE_STATUS_ALL

export const RP_VIEW_ACTIVE = 'active'
export const RP_VIEW_HISTORY = 'history'

export const rpMobileStatusTabs = [
  { id: RP_MOBILE_STATUS_ALL, label: 'All' },
  { id: 'PENDING_REQUESTER_MANAGER', label: 'Requester Manager' },
  { id: 'PENDING_DESTINATION_CHECKER', label: 'Destination Checker' },
  { id: 'PENDING_DESTINATION_MANAGER', label: 'Destination Manager' },
  { id: 'APPROVED', label: 'Approved' },
  { id: 'REJECTED', label: 'Rejected' },
  { id: 'VOIDED', label: 'Voided' },
]

// Halaman RP hanya berisi RP yang masih berjalan, jadi tab status final disembunyikan.
export function getRpStatusTabsForView(view = RP_VIEW_ACTIVE) {
  if (view === RP_VIEW_HISTORY) {
    return rpMobileStatusTabs
  }

  return rpMobileStatusTabs.filter(
    (tab) => tab.id === RP_MOBILE_STATUS_ALL || tab.id.startsWith('PENDING'),
  )
}
