import DetailFields from '../../details/DetailFields.jsx'
import DetailSection from '../../details/DetailSection.jsx'
import { getFirstValue } from './detailRpUtils.jsx'

// Catatan checker tersimpan di log approval, bukan di header RP. Log terurut dari yang terlama,
// jadi ambil yang terakhir jika RP pernah dicek lebih dari sekali.
function getCheckerNotes(rpDetail) {
  const logs = Array.isArray(rpDetail?.approval_logs) ? rpDetail.approval_logs : []
  const checkLogs = logs.filter((log) => log?.action === 'DESTINATION_CHECK')

  return getFirstValue(checkLogs[checkLogs.length - 1], ['notes'])
}

function TabsVendor({ rpDetail }) {
  const vendorFields = [
    {
      label: 'Vendor',
      value: [
        getFirstValue(rpDetail, ['vendor_code_snapshot', 'vendor_code'], ''),
        getFirstValue(rpDetail, ['vendor_name_snapshot', 'vendor_name'], ''),
      ].filter(Boolean).join(' - ') || getFirstValue(rpDetail, ['vendor_id', 'vendorId']),
    },
    {
      label: 'Category Payment',
      value:
        getFirstValue(rpDetail, ['payment_category_name_snapshot', 'payment_category_name'], '') ||
        getFirstValue(rpDetail, ['payment_category_id', 'paymentCategoryId']),
    },
    {
      label: 'Untuk Divisi',
      value: [
        getFirstValue(rpDetail, ['for_department_code_snapshot'], ''),
        getFirstValue(rpDetail, ['for_department_name_snapshot'], ''),
      ].filter(Boolean).join(' - ') ||
        getFirstValue(rpDetail, ['for_department_id', 'forDepartmentId']),
    },
    {
      label: 'Class',
      value: [
        getFirstValue(rpDetail, ['for_class_code_snapshot'], ''),
        getFirstValue(rpDetail, ['for_class_name_snapshot'], ''),
      ].filter(Boolean).join(' - ') ||
        getFirstValue(rpDetail, ['for_class_department_id', 'forClassDepartmentId']),
    },
    {
      label: 'Division To Process',
      value: [
        getFirstValue(rpDetail, ['destination_department_code_snapshot'], ''),
        getFirstValue(rpDetail, ['destination_department_name_snapshot'], ''),
        getFirstValue(rpDetail, ['destination_department_class_snapshot'], ''),
      ].filter(Boolean).join(' - ') ||
        getFirstValue(rpDetail, ['destination_department_id', 'destinationDepartmentId']),
    },
    {
      label: 'PIC',
      value: getFirstValue(rpDetail, ['pic_name', 'picName']),
    },
    {
      label: 'Vendor Source',
      value: getFirstValue(rpDetail, ['vendor_source', 'vendorSource']),
    },
    {
      label: 'Catatan dari Checker',
      value: getCheckerNotes(rpDetail),
      fullWidth: true,
    },
  ]

  return (
    <DetailSection title="Vendor & Process Information">
      <DetailFields fields={vendorFields} />
    </DetailSection>
  )
}

export default TabsVendor
