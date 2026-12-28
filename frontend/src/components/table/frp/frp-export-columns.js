import { formatExportDate, formatExportDateTime } from '../../../services/exportXlsx.js'
import { isRpSourcedFrp } from './frp-button-access.js'

function formatStatus(value) {
  const status = String(value ?? '').trim()

  if (!status) {
    return ''
  }

  return status
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

function joinParts(...parts) {
  return parts.filter((part) => part !== undefined && part !== null && String(part).trim() !== '').join(' · ')
}

// Satu baris per item FRP. Data header diulang agar tetap bisa difilter di Excel,
// tapi total FRP hanya di baris item pertama supaya tidak terhitung ganda saat dijumlahkan.
export function buildFrpExportRows(frpList = []) {
  return frpList.flatMap((frp) => {
    const items = Array.isArray(frp?.export_items) && frp.export_items.length ? frp.export_items : [null]

    return items.map((item, index) => ({
      ...frp,
      export_item: item,
      ...(index > 0 ? { total_amount: null, total_amount_idr: null } : {}),
    }))
  })
}

export const frpExportColumns = [
  { key: 'frp_number', header: 'FRP Number', width: 22 },
  { key: 'frp_date', header: 'FRP Date', value: (frp) => formatExportDate(frp?.frp_date), width: 12 },
  { key: 'source', header: 'Source', value: (frp) => (isRpSourcedFrp(frp) ? 'RP' : 'FRP'), width: 8 },
  { key: 'source_rp_number', header: 'RP Number', width: 22 },
  { key: 'status', header: 'Status', value: (frp) => formatStatus(frp?.status), width: 12 },
  { key: 'company_name_snapshot', header: 'Company', width: 28 },
  {
    key: 'department',
    header: 'Department',
    value: (frp) => joinParts(frp?.department_name_snapshot, frp?.department_class_snapshot),
    width: 28,
  },
  {
    key: 'target_department',
    header: 'Untuk Kebutuhan Divisi',
    // FRP lama belum menyimpan target divisi; budget-nya memakai divisi pembuat.
    value: (frp) =>
      frp?.target_department_id
        ? joinParts(frp.target_department_name_snapshot, frp.target_department_class_snapshot)
        : joinParts(frp?.department_name_snapshot, frp?.department_class_snapshot),
    width: 28,
  },
  { key: 'requested_by_name', header: 'Request By', width: 24 },
  { key: 'vendor_name_snapshot', header: 'Vendor', width: 30 },
  { key: 'destination_bank_name', header: 'Destination Bank', width: 24 },
  { key: 'destination_bank_account', header: 'Destination Account', width: 24 },
  { key: 'destination_bank_account_name', header: 'Destination Account Name', width: 30 },
  { key: 'description', header: 'Description', width: 40 },
  { key: 'budget_code', header: 'Budget Code', value: (frp) => frp?.export_item?.budget_code_snapshot, width: 22 },
  {
    key: 'budget_project_name',
    header: 'Project Name/Budget Name',
    value: (frp) => frp?.export_item?.budget_project_name_snapshot,
    width: 36,
  },
  { key: 'memo', header: 'Memo', value: (frp) => frp?.export_item?.memo, width: 40 },
  { key: 'quantity', header: 'Qty', type: 'number', value: (frp) => frp?.export_item?.quantity, width: 10 },
  { key: 'item_amount', header: 'Amount (Detail)', type: 'number', value: (frp) => frp?.export_item?.amount, width: 18 },
  { key: 'currency_code', header: 'Currency', width: 10 },
  { key: 'exchange_rate', header: 'Exchange Rate', type: 'number', width: 14 },
  { key: 'total_amount', header: 'Total Amount', type: 'number', width: 18 },
  { key: 'total_amount_idr', header: 'Total Amount (IDR)', type: 'number', width: 20 },
  { key: 'internal_po_number', header: 'Internal PO', width: 18 },
  {
    key: 'external_document_type',
    header: 'External Document Type',
    value: (frp) => frp?.external_document_type_name_snapshot || frp?.external_document_type_code_snapshot,
    width: 24,
  },
  { key: 'external_document_number', header: 'External Doc No.', width: 20 },
  {
    key: 'payment_method',
    header: 'Payment Method',
    value: (frp) => frp?.payment_method_name_snapshot || frp?.payment_method_code_snapshot,
    width: 20,
  },
  { key: 'payment_date', header: 'Payment Date', value: (frp) => formatExportDate(frp?.payment_date), width: 14 },
  { key: 'approved_by_name', header: 'Approved By', width: 22 },
  { key: 'approved_at', header: 'Approved At', value: (frp) => formatExportDateTime(frp?.approved_at), width: 18 },
  { key: 'rejected_by_name', header: 'Rejected By', width: 22 },
  { key: 'rejected_reason', header: 'Rejected Reason', width: 30 },
  { key: 'reverted_by_name', header: 'Reverted By', width: 22 },
  { key: 'reverted_reason', header: 'Reverted Reason', width: 30 },
  { key: 'created_at', header: 'Created At', value: (frp) => formatExportDateTime(frp?.created_at), width: 18 },
  { key: 'updated_at', header: 'Updated At', value: (frp) => formatExportDateTime(frp?.updated_at), width: 18 },
]
