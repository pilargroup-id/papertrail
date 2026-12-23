// Validasi periode budget FRP/RP: hanya TAHUN tanggal dokumen yang dicek terhadap tahun
// budget (period_year master budget + tahun Budget Adjustment budget tersebut). Bulan tidak
// membatasi. Aturan yang sama ditegakkan backend di services/budget/budgetPeriod.service.js.

/** '2026-12-15' -> { year: 2026 }; null jika tanggal kosong/tidak valid. */
export function getPeriodFromDate(dateValue) {
  const match = /^(\d{4})-\d{2}/.exec(String(dateValue ?? ''))

  return match ? { year: Number(match[1]) } : null
}

/** Periode (tahun) dari baris budget API. null jika tahun tidak diisi di master budget. */
export function getBudgetPeriod(budget) {
  return {
    year: Number(budget?.period_year) || null,
  }
}

/**
 * Semua tahun tempat budget bisa dipakai: `available_periods` dari API (periode master +
 * periode adjustment), diringkas per tahun. Fallback ke periode master bila API belum mengirimnya.
 */
export function getBudgetPeriods(budget) {
  const periods = Array.isArray(budget?.available_periods)
    ? budget.available_periods.map(getBudgetPeriod)
    : [getBudgetPeriod(budget)]
  const years = [...new Set(periods.map((period) => period.year).filter(Boolean))]

  return years.map((year) => ({ year }))
}

export function formatPeriod(period) {
  return period?.year ? `Tahun ${period.year}` : ''
}

/** Budget tanpa tahun tidak terikat tahun tertentu, jadi selalu dianggap cocok. */
function matchesPeriod(budgetPeriod, period) {
  return !budgetPeriod.year || !period.year || budgetPeriod.year === period.year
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

/** { year: 2026 } -> '2026'; kosong jika tahun tidak ada. */
export function getPeriodKey(period) {
  return period?.year ? String(period.year) : ''
}

/**
 * Pilihan periode (tahun) dari budget eligible (terbaru dulu). Tahun tanggal dokumen selalu
 * disertakan walau belum ada budget-nya, karena itu nilai default field Periode.
 */
export function getBudgetPeriodOptions(budgetOptions, documentPeriod) {
  const periodsByKey = new Map()

  ;[
    documentPeriod,
    ...budgetOptions.flatMap((option) =>
      Array.isArray(option.periods) ? option.periods : [option.period],
    ),
  ].forEach((period) => {
    const key = getPeriodKey(period)

    if (key && !periodsByKey.has(key)) {
      periodsByKey.set(key, { value: key, label: formatPeriod(period), period: { year: period.year } })
    }
  })

  return [...periodsByKey.values()].sort((a, b) => b.value.localeCompare(a.value))
}

export function getBudgetPeriodError(option, dateValue, dateLabel = 'FRP Date') {
  const period = getPeriodFromDate(dateValue)

  if (isBudgetInPeriod(option, period)) {
    return ''
  }

  return `Budget tidak tersedia untuk tahun ${dateLabel} (${period.year}).`
}

/** Pesan ringkas untuk field tanggal dokumen; kosong jika semua budget item sesuai tahun. */
export function getItemsBudgetPeriodError(items, budgetOptions, dateValue) {
  const mismatchedCount = items.filter((item) => {
    const option = item.budget_id
      ? budgetOptions.find((budgetOption) => String(budgetOption.value) === String(item.budget_id))
      : null

    return Boolean(getBudgetPeriodError(option, dateValue))
  }).length

  return mismatchedCount > 0
    ? `${mismatchedCount} item memakai budget di luar ${formatPeriod(getPeriodFromDate(dateValue))}.`
    : ''
}
