import { formatExportDate, formatExportDateTime } from '../../../services/exportXlsx.js'
import { getApprovedRpStatusLabel, getRpFrpNumberDisplay } from './rp-button-access.js'

const RP_STATUS_LABELS = {
  PENDING_REQUESTER_MANAGER: 'Pending Requester Manager',
  PENDING_DESTINATION_CHECKER: 'Pending Destination Checker',
  PENDING_DESTINATION_MANAGER: 'Pending Destination Manager',
}

function getStatusValue(rp) {
  return String(rp?.status ?? '')
    .trim()
    .replace(/[\s-]+/g, '_')
    .replace(/_+/g, '_')
    .toUpperCase()
}

function formatRpStatus(rp) {
  const status = getStatusValue(rp)

  if (!status) {
    return ''
  }

  if (status === 'APPROVED') {
    return getApprovedRpStatusLabel(rp)
  }

  return (
    RP_STATUS_LABELS[status] ??
    status
      .toLowerCase()
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
  )
}

function joinParts(...parts) {
  return parts.filter((part) => part !== undefined && part !== null && String(part).trim() !== '').join(' · ')
}

export const rpExportColumns = [
  { key: 'rp_number', header: 'RP Number', width: 22 },
  { key: 'converted_frp_number', header: 'FRP Number', value: (rp) => getRpFrpNumberDisplay(rp), width: 40 },
  { key: 'status', header: 'Status', value: formatRpStatus, width: 26 },
  { key: 'company_name_snapshot', header: 'Company', width: 28 },
  {
    key: 'department',
    header: 'Department',
    value: (rp) => joinParts(rp?.department_name_snapshot, rp?.department_class_snapshot),
    width: 28,
  },
  { key: 'requested_by_name', header: 'Request By', width: 24 },
  {
    key: 'destination_department',
    header: 'Destination Department',
    value: (rp) =>
      joinParts(rp?.destination_department_name_snapshot, rp?.destination_department_class_snapshot),
    width: 28,
  },
  { key: 'pic_name', header: 'Destination PIC', width: 22 },
  { key: 'payment_category_name_snapshot', header: 'Payment Category', width: 22 },
  { key: 'vendor_name_snapshot', header: 'Vendor', width: 30 },
  { key: 'description', header: 'Description', width: 40 },
  { key: 'date_required', header: 'Date Required', value: (rp) => formatExportDate(rp?.date_required), width: 14 },
  { key: 'total_amount', header: 'Total Amount', type: 'number', width: 18 },
  { key: 'requester_manager_approved_by_name', header: 'Req. Manager Approved By', width: 24 },
  {
    key: 'requester_manager_approved_at',
    header: 'Req. Manager Approved At',
    value: (rp) => formatExportDateTime(rp?.requester_manager_approved_at),
    width: 18,
  },
  { key: 'destination_checked_by_name', header: 'Dest. Checked By', width: 22 },
  {
    key: 'destination_checked_at',
    header: 'Dest. Checked At',
    value: (rp) => formatExportDateTime(rp?.destination_checked_at),
    width: 18,
  },
  { key: 'destination_manager_approved_by_name', header: 'Dest. Manager Approved By', width: 24 },
  {
    key: 'destination_manager_approved_at',
    header: 'Dest. Manager Approved At',
    value: (rp) => formatExportDateTime(rp?.destination_manager_approved_at),
    width: 18,
  },
  { key: 'rejected_by_name', header: 'Rejected By', width: 22 },
  { key: 'rejected_reason', header: 'Rejected Reason', width: 30 },
  { key: 'reverted_by_name', header: 'Reverted By', width: 22 },
  { key: 'reverted_reason', header: 'Reverted Reason', width: 30 },
  { key: 'created_at', header: 'Created At', value: (rp) => formatExportDateTime(rp?.created_at), width: 18 },
  { key: 'updated_at', header: 'Updated At', value: (rp) => formatExportDateTime(rp?.updated_at), width: 18 },
]
