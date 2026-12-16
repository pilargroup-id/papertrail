import DataTableActivityLogs from '../../components/table/logs/DataTableActivityLogs.jsx'
import api from '../../services/api.js'
import LogsTablePage from './LogsTablePage.jsx'
import { toIdOptions, toValueOptions } from './logsFilterUtils.js'

const initialFilters = {
  module: '',
  action: '',
  entityType: '',
  department: '',
  dateFrom: '',
  dateTo: '',
}

function getFields(options) {
  return [
    { name: 'module', label: 'Module', options: toValueOptions(options.modules) },
    { name: 'action', label: 'Action', options: toValueOptions(options.actions) },
    { name: 'entityType', label: 'Entity', options: toValueOptions(options.entity_types) },
    { name: 'department', label: 'Departemen Actor', options: toIdOptions(options.departments) },
    { name: 'dateFrom', label: 'Dari Tanggal', type: 'date' },
    { name: 'dateTo', label: 'Sampai Tanggal', type: 'date' },
  ]
}

function toParams(filters) {
  return {
    module: filters.module,
    action: filters.action,
    entity_type: filters.entityType,
    actor_department_id: filters.department,
    date_from: filters.dateFrom,
    date_to: filters.dateTo,
  }
}

function ActivityLogsPage() {
  return (
    <LogsTablePage
      title="Activity Logs"
      idPrefix="activity-logs"
      searchPlaceholder="Cari actor, module, action, deskripsi..."
      resource={api.logs.activities}
      initialFilters={initialFilters}
      getFields={getFields}
      toParams={toParams}
      TableComponent={DataTableActivityLogs}
    />
  )
}

export default ActivityLogsPage
