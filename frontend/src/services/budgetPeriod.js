// Validasi periode budget FRP: bulan & tahun FRP Date harus termasuk periode yang tersedia
// untuk budget item (periode master budget + periode Budget Adjustment budget tersebut).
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

/**
 * Semua periode tempat budget bisa dipakai: `available_periods` dari API (periode master +
 * periode adjustment). Fallback ke periode master bila API belum mengirimnya.
 */
export function getBudgetPeriods(budget) {
  const periods = Array.isArray(budget?.available_periods)
    ? budget.available_periods.map(getBudgetPeriod)
    : [getBudgetPeriod(budget)]

  return periods.filter((period) => period.year || period.month)
}

export function formatPeriod(period) {
  return [MONTH_NAMES[Number(period?.month) - 1], period?.year].filter(Boolean).join(' ')
}

/** Budget tanpa periode tidak terikat bulan/tahun tertentu, jadi selalu dianggap cocok. */
function matchesPeriod(budgetPeriod, period) {
  return (
    (!budgetPeriod.year || budgetPeriod.year === period.year) &&
    (!budgetPeriod.month || budgetPeriod.month === period.month)
  )
}

export function isBudgetInPeriod(option, period) {
  if (!period || !option) {
    return true
  }

  const periods = Array.isArray(option.periods) ? option.periods : [option.period].filter(Boolean)

  if (!periods.length) {
    return true
  }

  return periods.some((budgetPeriod) => matchesPeriod(budgetPeriod, period))
}

/** { year: 2026, month: 12 } -> '2026-12'; kosong jika tahun/bulan tidak lengkap. */
export function getPeriodKey(period) {
  return period?.year && period?.month
    ? `${period.year}-${String(period.month).padStart(2, '0')}`
    : ''
}

/**
 * Pilihan periode dari budget eligible (terbaru dulu). Periode FRP Date selalu disertakan
 * walau belum ada budget-nya, karena itu nilai default field Periode.
 */
export function getBudgetPeriodOptions(budgetOptions, frpPeriod) {
  const periodsByKey = new Map()

  ;[
    frpPeriod,
    ...budgetOptions.flatMap((option) =>
      Array.isArray(option.periods) ? option.periods : [option.period],
    ),
  ].forEach((period) => {
    const key = getPeriodKey(period)

    if (key && !periodsByKey.has(key)) {
      periodsByKey.set(key, { value: key, label: formatPeriod(period), period })
    }
  })

  return [...periodsByKey.values()].sort((a, b) => b.value.localeCompare(a.value))
}

export function getBudgetPeriodError(option, dateValue) {
  const period = getPeriodFromDate(dateValue)

  if (isBudgetInPeriod(option, period)) {
    return ''
  }

  return `Budget tidak tersedia untuk periode FRP Date (${formatPeriod(period)}).`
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
