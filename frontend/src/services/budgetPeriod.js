// Validasi periode budget FRP: bulan & tahun FRP Date harus sama dengan periode budget item.
// Aturan yang sama ditegakkan backend di services/budget/budgetPeriod.service.js.

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
]

/** '2026-12-15' -> { year: 2026, month: 12 }; null jika tanggal kosong/tidak valid. */
export function getPeriodFromDate(dateValue) {
  const match = /^(\d{4})-(\d{2})/.exec(String(dateValue ?? ''))

  return match ? { year: Number(match[1]), month: Number(match[2]) } : null
}

/** Periode dari baris budget API. Bagian yang tidak diisi di master budget bernilai null. */
export function getBudgetPeriod(budget) {
  return {
    year: Number(budget?.period_year) || null,
    month: Number(budget?.period_month) || null,
  }
}

export function formatPeriod(period) {
  return [MONTH_NAMES[Number(period?.month) - 1], period?.year].filter(Boolean).join(' ')
}

/** Budget tanpa periode tidak terikat bulan/tahun tertentu, jadi selalu dianggap cocok. */
export function isBudgetInPeriod(option, period) {
  const budgetPeriod = option?.period

  if (!period || !budgetPeriod) {
    return true
  }

  return (
    (!budgetPeriod.year || budgetPeriod.year === period.year) &&
    (!budgetPeriod.month || budgetPeriod.month === period.month)
  )
}

export function getBudgetPeriodError(option, dateValue) {
  const period = getPeriodFromDate(dateValue)

  if (isBudgetInPeriod(option, period)) {
    return ''
  }

  return `Periode budget ${formatPeriod(option.period)} tidak sesuai FRP Date (${formatPeriod(period)}).`
}

/** Pesan ringkas untuk field FRP Date; kosong jika semua budget item sesuai periode. */
export function getItemsBudgetPeriodError(items, budgetOptions, dateValue) {
  const mismatchedCount = items.filter((item) => {
    const option = item.budget_id
      ? budgetOptions.find((budgetOption) => String(budgetOption.value) === String(item.budget_id))
      : null

    return Boolean(getBudgetPeriodError(option, dateValue))
  }).length

  return mismatchedCount > 0
    ? `${mismatchedCount} item memakai budget di luar periode ${formatPeriod(getPeriodFromDate(dateValue))}.`
    : ''
}
