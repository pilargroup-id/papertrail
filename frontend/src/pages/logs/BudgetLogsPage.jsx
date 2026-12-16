import DataTableLogBudget from '../../components/table/logs/DataTableLogBudget.jsx'
import api from '../../services/api.js'
import LogsTablePage from './LogsTablePage.jsx'
import { toIdOptions, toValueOptions } from './logsFilterUtils.js'

const initialFilters = {
  transactionType: '',
  sourceModule: '',
  budgetType: '',
  company: '',
  department: '',
  period: '',
  dateFrom: '',
  dateTo: '',
}

// REVERT_FINALIZE -> Revert Finalize, sama seperti label di tabel.
function formatTransactionType(value) {
  return String(value)
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

function getFields(options) {
  return [
    {
      name: 'transactionType',
      label: 'Transaction',
      options: toValueOptions(options.transaction_types, formatTransactionType),
    },
    { name: 'sourceModule', label: 'Source', options: toValueOptions(options.source_modules) },
    { name: 'budgetType', label: 'Budget Type', options: toIdOptions(options.budget_types) },
    { name: 'company', label: 'Company', options: toIdOptions(options.companies) },
    { name: 'department', label: 'Departemen', options: toIdOptions(options.departments) },
    { name: 'period', label: 'Periode Budget', type: 'month' },
    { name: 'dateFrom', label: 'Dari Tanggal', type: 'date' },
    { name: 'dateTo', label: 'Sampai Tanggal', type: 'date' },
  ]
}

function toParams(filters) {
  const [periodYear, periodMonth] = filters.period.split('-')

  return {
    transaction_type: filters.transactionType,
    source_module: filters.sourceModule,
    budget_type_id: filters.budgetType,
    company_id: filters.company,
    department_id: filters.department,
    period_year: periodYear,
    period_month: periodMonth,
    date_from: filters.dateFrom,
    date_to: filters.dateTo,
  }
}

function BudgetLogsPage() {
  return (
    <LogsTablePage
      title="Budget Logs"
      idPrefix="budget-logs"
      searchPlaceholder="Cari kode budget, project, source..."
      resource={api.logs.budgetUsages}
      initialFilters={initialFilters}
      getFields={getFields}
      toParams={toParams}
      TableComponent={DataTableLogBudget}
    />
  )
}

export default BudgetLogsPage
