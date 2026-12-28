export const FRP_MOBILE_STATUS_ALL = 'ALL'

export const FRP_VIEW_ACTIVE = 'active'
export const FRP_VIEW_HISTORY = 'history'

// Status yang dimuat tiap halaman. FRP PENDING dibagi oleh isFrpAwaitingCurrentUser: yang perlu
// diproses user tampil di halaman FRP, yang menunggu orang lain tampil di History FRP.
export const FRP_VIEW_STATUSES = {
  [FRP_VIEW_ACTIVE]: ['PENDING'],
  [FRP_VIEW_HISTORY]: ['PENDING', 'APPROVED', 'REJECTED'],
}

// Tab status History FRP. Halaman FRP hanya berisi satu status, jadi tidak memakai tab.
export const frpMobileStatusTabs = [
  { id: FRP_MOBILE_STATUS_ALL, label: 'All' },
  { id: 'PENDING', label: 'Pending' },
  { id: 'APPROVED', label: 'Approved' },
  { id: 'REJECTED', label: 'Rejected' },
]
