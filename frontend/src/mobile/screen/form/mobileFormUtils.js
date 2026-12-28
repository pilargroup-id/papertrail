export function toNumber(value) {
  const numberValue = Number(value)

  return Number.isFinite(numberValue) ? numberValue : 0
}

export function formatCurrency(value, currency = 'IDR') {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: currency || 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: currency === 'IDR' ? 0 : 2,
  }).format(toNumber(value))
}

// '-' bila budget belum dipilih atau nilainya tidak dikirim backend.
export function formatBudgetValue(option, metaKey) {
  const value = option?.meta?.[metaKey]

  return value === undefined || value === null || value === '' ? '-' : formatCurrency(value)
}

export function sumItemAmount(items) {
  // Estimasi value = nominal item; tidak dikalikan jumlah.
  return items.reduce((total, item) => total + toNumber(item.unit_price), 0)
}

export function findBudgetOption(budgetOptions, budgetId) {
  return budgetOptions.find((option) => String(option.value) === String(budgetId))
}

export function isIntegerInputValue(value) {
  return value === '' || /^\d+$/.test(value)
}

export function preventNonIntegerInput(event) {
  if (['e', 'E', '+', '-', '.', ','].includes(event.key)) {
    event.preventDefault()
  }
}

// Tab yang memuat field error. tabFields: { idTab: [namaField, ...] }; error item berawalan "items".
export function getErrorTabs(fieldErrors, tabFields) {
  const errorFields = Object.keys(fieldErrors ?? {}).filter((field) => fieldErrors[field])

  return Object.keys(tabFields).filter((tabId) =>
    errorFields.some((field) => tabFields[tabId].includes(field.split('.')[0])),
  )
}
