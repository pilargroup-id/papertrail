import { Fragment, useEffect, useId, useState } from 'react'
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded'
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  IconButton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableFooter,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'

import api from '../../../services/api.js'
import { BudgetDialogHeader, BudgetSelectField } from './BudgetFormFields.jsx'
import {
  budgetLabel,
  currentYear,
  findOption,
  formatBalance,
  getRowsFromResponse,
  monthOptions,
  toCents,
  yearOptions,
} from './budgetFormUtils.js'

const PAGE_LIMIT = 100
// Batas aman agar dialog tidak terus memanggil API bila data sangat banyak.
const MAX_PAGES = 20
const positiveColor = '#14675e'
const negativeColor = '#b42318'
const usageColor = '#b54708'

const dateTimeFormatter = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' })

function formatDateTime(value) {
  const date = new Date(value)

  return value && !Number.isNaN(date.getTime()) ? dateTimeFormatter.format(date) : '-'
}

function formatSigned(cents) {
  if (!cents) {
    return formatBalance(0)
  }

  return `${cents < 0 ? '−' : '+'}${formatBalance(Math.abs(cents))}`
}

function signedColor(cents) {
  if (!cents) {
    return 'text.secondary'
  }

  return cents < 0 ? negativeColor : positiveColor
}

function getYearOptions(budgetYear) {
  const year = Number(budgetYear)

  if (!Number.isInteger(year) || findOption(yearOptions, year)) {
    return yearOptions
  }

  return [...yearOptions, { value: year, label: String(year) }].sort((a, b) => a.value - b.value)
}

/** Ambil nominal bertanda (cents) untuk budget ini dari baris pergerakan transaksi adjustment. */
function getSignedCents(transaction, budgetId) {
  const lines = transaction.lines ?? []
  const line = lines.find((item) => String(item.budget_id) === String(budgetId)) ?? lines[0]
  const cents = toCents(line?.amount ?? transaction.amount) ?? 0

  return line?.movement_type === 'DECREASE' ? -Math.abs(cents) : Math.abs(cents)
}

function buildRecap(transactions, usages, budgetId) {
  const months = monthOptions.map((month) => ({
    ...month,
    increaseCents: 0,
    decreaseCents: 0,
    usageCents: 0,
    transactions: [],
    usages: [],
  }))

  usages.forEach((usage) => {
    const month = months[Number(usage.period_month) - 1]
    const cents = toCents(usage.reserved_amount) ?? 0

    if (!month || !cents) {
      return
    }

    month.usageCents += cents
    month.usages.push({ ...usage, cents })
  })

  transactions.forEach((transaction) => {
    const month = months[Number(transaction.period_month) - 1]

    if (!month) {
      return
    }

    const signedCents = getSignedCents(transaction, budgetId)

    if (signedCents < 0) {
      month.decreaseCents += -signedCents
    } else {
      month.increaseCents += signedCents
    }
    month.transactions.push({ ...transaction, signedCents })
  })

  return months
}

async function loadYearAdjustments(budgetId, year, signal) {
  const rows = []

  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const response = await api.budgets.budgetTransactions(
      budgetId,
      { transaction_type: 'ADJUSTMENT', period_year: year, page, limit: PAGE_LIMIT },
      { signal },
    )
    const pageRows = getRowsFromResponse(response)

    rows.push(...pageRows)

    const totalPages = Number(response?.meta?.totalPages) || 1

    if (pageRows.length < PAGE_LIMIT || page >= totalPages) {
      return { rows, isTruncated: false }
    }
  }

  return { rows, isTruncated: true }
}

/** Pemakaian budget oleh FRP/RP yang dicatat per periode (bulan FRP Date). */
async function loadYearUsages(budgetId, year, signal) {
  const response = await api.budgets.usagePeriods(budgetId, { period_year: year }, { signal })
  const data = response?.data?.rows ? response.data : (response?.data?.data ?? response?.data ?? {})

  return {
    usages: getRowsFromResponse(data),
    openingCents: toCents(data.opening_amount),
    remainingCents: toCents(data.budget_remaining),
  }
}

function SummaryTile({ label, cents, color, unsigned = false }) {
  return (
    <Box sx={{ flex: 1, minWidth: 0, px: 1.5, py: 1.25, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
      <Typography variant="caption" component="div" color="text.secondary">{label}</Typography>
      <Typography
        variant="subtitle2"
        sx={{ fontWeight: 700, color, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}
      >
        {cents === null || unsigned ? formatBalance(cents) : formatSigned(cents)}
      </Typography>
    </Box>
  )
}

const usageStatusLabels = {
  APPROVED: 'Approved',
  PENDING: 'Pending',
  REVISION: 'Revisi',
  DRAFT: 'Draft',
}

function MonthTransactions({ transactions, usages = [] }) {
  return (
    <Stack spacing={1} sx={{ py: 1 }}>
      {usages.map((usage) => (
        <Stack
          key={`${usage.source_module}-${usage.source_header_id}`}
          direction="row"
          spacing={1.5}
          sx={{ justifyContent: 'space-between', alignItems: 'flex-start', minWidth: 0 }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
              <Box component="span" sx={{ fontWeight: 600 }}>
                {usage.document_number || usage.source_module}
              </Box>
              {usage.document_description ? ` · ${usage.document_description}` : ''}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Pemakaian {usage.source_module}
              {usage.document_status
                ? ` · ${usageStatusLabels[usage.document_status] ?? usage.document_status}`
                : ''}
              {' · '}
              {formatDateTime(usage.last_activity_at)}
            </Typography>
          </Box>
          <Typography
            variant="body2"
            sx={{
              flexShrink: 0,
              fontWeight: 700,
              whiteSpace: 'nowrap',
              fontVariantNumeric: 'tabular-nums',
              color: usageColor,
            }}
          >
            {formatSigned(-usage.cents)}
          </Typography>
        </Stack>
      ))}
      {transactions.map((transaction) => (
        <Stack
          key={transaction.id}
          direction="row"
          spacing={1.5}
          sx={{ justifyContent: 'space-between', alignItems: 'flex-start', minWidth: 0 }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" sx={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>
              {transaction.reason || '-'}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {formatDateTime(transaction.created_at)} · {transaction.created_by_user_name || '-'}
            </Typography>
          </Box>
          <Typography
            variant="body2"
            sx={{
              flexShrink: 0,
              fontWeight: 700,
              whiteSpace: 'nowrap',
              fontVariantNumeric: 'tabular-nums',
              color: signedColor(transaction.signedCents),
            }}
          >
            {formatSigned(transaction.signedCents)}
          </Typography>
        </Stack>
      ))}
    </Stack>
  )
}

function DialogBudgetPeriodRecap({ budget, onClose }) {
  const titleId = useId()
  const budgetId = budget?.id
  const masterYear = Number(budget?.period_year)
  const masterMonth = Number(budget?.period_month)
  const [year, setYear] = useState(Number.isInteger(masterYear) && masterYear > 0 ? masterYear : currentYear)
  const [result, setResult] = useState({ year: null, rows: [], usages: [], isTruncated: false, error: '' })
  const [expandedMonth, setExpandedMonth] = useState(null)
  const isLoading = result.year !== year

  useEffect(() => {
    const controller = new AbortController()

    Promise.all([
      loadYearAdjustments(budgetId, year, controller.signal),
      loadYearUsages(budgetId, year, controller.signal),
    ])
      .then(([{ rows, isTruncated }, { usages, openingCents, remainingCents }]) => {
        if (!controller.signal.aborted) {
          setResult({ year, rows, usages, openingCents, remainingCents, isTruncated, error: '' })
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setResult({
            year,
            rows: [],
            usages: [],
            isTruncated: false,
            error: error.message || 'Gagal memuat rekap periode.',
          })
        }
      })

    return () => controller.abort()
  }, [budgetId, year])

  const months = buildRecap(isLoading ? [] : result.rows, isLoading ? [] : result.usages ?? [], budgetId)
  const totalIncrease = months.reduce((sum, month) => sum + month.increaseCents, 0)
  const totalDecrease = months.reduce((sum, month) => sum + month.decreaseCents, 0)
  const totalUsage = months.reduce((sum, month) => sum + month.usageCents, 0)
  const totalNet = totalIncrease - totalDecrease - totalUsage
  // Nilai awal budget (sebelum adjustment pertama) masuk di bulan periode master budget.
  const isMasterYear = year === masterYear
  const openingCents = !isLoading && isMasterYear ? (result.openingCents ?? 0) : 0
  const recapBalance = openingCents + totalNet
  const remainingCents = isLoading ? null : (result.remainingCents ?? null)
  const isBalanced = remainingCents !== null && remainingCents === recapBalance
  const totalCount = months.reduce(
    (sum, month) => sum + month.transactions.length + month.usages.length,
    0,
  )
  const masterMonthLabel = findOption(monthOptions, masterMonth)?.label
  const showTotals = !isLoading && !result.error

  return (
    <Dialog
      open
      fullWidth
      maxWidth="lg"
      aria-labelledby={titleId}
      onClose={onClose}
      slotProps={{
        paper: {
          sx: {
            width: { xs: 'calc(100% - 24px)', sm: 'calc(100% - 64px)' },
            maxHeight: { xs: 'calc(100% - 24px)', sm: 'calc(100% - 64px)' },
            m: { xs: 1.5, sm: 4 },
            borderRadius: { xs: '16px', sm: '24px' },
          },
        },
      }}
    >
      <BudgetDialogHeader titleId={titleId} title="Rekap Budget per Periode" onClose={onClose} />
      <DialogContent sx={{ px: { xs: 2, sm: 2.5 }, py: { xs: 1.5, sm: 2 } }}>
        <Stack spacing={{ xs: 1.5, sm: 2 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'flex-start' } }}>
            <Box sx={{ flex: 1, minWidth: 0, px: 1.75, py: 1.25, border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
              <Typography variant="caption" component="div" color="text.secondary">Budget</Typography>
              <Typography variant="body2" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>
                {budgetLabel(budget)}
              </Typography>
              <Typography variant="caption" component="div" color="text.secondary" sx={{ mt: 0.5 }}>
                Periode master budget: {masterMonthLabel && masterYear ? `${masterMonthLabel} ${masterYear}` : '-'}
              </Typography>
            </Box>
            <Box sx={{ width: { xs: '100%', sm: 160 }, flexShrink: 0 }}>
              <BudgetSelectField
                disableClearable
                label="Tahun periode"
                value={year}
                options={getYearOptions(masterYear)}
                onChange={(value) => {
                  setYear(Number(value))
                  setExpandedMonth(null)
                }}
              />
            </Box>
          </Stack>

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            <SummaryTile
              label={isMasterYear ? 'Saldo Awal' : 'Saldo Awal (tahun master)'}
              cents={showTotals ? openingCents : null}
              color="text.primary"
              unsigned
            />
            <SummaryTile label="Total Penambahan" cents={showTotals ? totalIncrease : null} color={positiveColor} />
            <SummaryTile label="Total Pengurangan" cents={showTotals ? -totalDecrease : null} color={negativeColor} />
            <SummaryTile label="Total Pemakaian" cents={showTotals ? -totalUsage : null} color={usageColor} />
            <SummaryTile label="Sisa (Rekap)" cents={showTotals ? recapBalance : null} color="text.primary" unsigned />
          </Stack>

          {showTotals && remainingCents !== null ? (
            <Alert severity={isBalanced ? 'success' : 'info'} sx={{ py: 0.25 }}>
              Saldo awal {formatBalance(openingCents)} + net {formatSigned(totalNet)} ={' '}
              <strong>{formatBalance(recapBalance)}</strong>. Budget remaining saat ini{' '}
              <strong>{formatBalance(remainingCents)}</strong>
              {isBalanced
                ? ' — sesuai.'
                : `. Selisih ${formatSigned(remainingCents - recapBalance)} berasal dari transaksi di luar tahun ${year}, transfer budget, atau pemakaian tanpa periode (RP).`}
            </Alert>
          ) : null}

          {result.error && !isLoading ? <Alert severity="error">{result.error}</Alert> : null}
          {result.isTruncated && !isLoading ? (
            <Alert severity="warning">
              Data adjustment tahun ini terlalu banyak; rekap hanya menghitung {result.rows.length} transaksi terbaru.
            </Alert>
          ) : null}

          <TableContainer
            tabIndex={0}
            role="region"
            aria-label={`Rekap budget tahun ${year}`}
            aria-busy={isLoading}
            sx={{ position: 'relative', border: '1px solid', borderColor: 'divider', borderRadius: '8px' }}
          >
            <Table
              size="small"
              sx={{
                minWidth: 800,
                '& .MuiTableCell-root': { px: 1.5, py: 1, borderColor: 'divider', fontSize: '0.8125rem' },
                '& .MuiTableHead-root .MuiTableCell-root': {
                  bgcolor: 'rgba(52, 73, 104, 0.04)',
                  color: 'text.secondary',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                },
                '& .MuiTableFooter-root .MuiTableCell-root': {
                  fontWeight: 700,
                  borderBottom: 0,
                  bgcolor: 'rgba(52, 73, 104, 0.04)',
                },
                '& td[data-numeric]': { whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' },
              }}
            >
              <TableHead>
                <TableRow>
                  <TableCell sx={{ width: 44 }} />
                  <TableCell>Bulan</TableCell>
                  <TableCell align="right">Transaksi</TableCell>
                  <TableCell align="right">Saldo Awal</TableCell>
                  <TableCell align="right">Penambahan</TableCell>
                  <TableCell align="right">Pengurangan</TableCell>
                  <TableCell align="right">Pemakaian</TableCell>
                  <TableCell align="right">Net</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {months.map((month) => {
                  const hasTransactions = month.transactions.length + month.usages.length > 0
                  const isExpanded = expandedMonth === month.value && hasTransactions
                  const isMasterPeriod = year === masterYear && month.value === masterMonth
                  const monthOpeningCents = isMasterPeriod ? openingCents : 0
                  const hasValues = hasTransactions || Boolean(monthOpeningCents)
                  const netCents = month.increaseCents - month.decreaseCents - month.usageCents
                  const detailId = `${titleId}-month-${month.value}`

                  return (
                    <Fragment key={month.value}>
                      <TableRow
                        sx={{
                          bgcolor: isMasterPeriod ? 'rgba(20, 103, 94, 0.05)' : undefined,
                          '& > .MuiTableCell-root': { borderBottom: isExpanded ? 0 : undefined },
                        }}
                      >
                        <TableCell padding="none" align="center">
                          {hasTransactions ? (
                            <IconButton
                              size="small"
                              aria-expanded={isExpanded}
                              aria-controls={detailId}
                              aria-label={`${isExpanded ? 'Sembunyikan' : 'Lihat'} rincian ${month.label} ${year}`}
                              onClick={() => setExpandedMonth(isExpanded ? null : month.value)}
                            >
                              <KeyboardArrowDownRoundedIcon
                                fontSize="small"
                                sx={{ transition: 'transform 150ms', transform: isExpanded ? 'rotate(180deg)' : 'none' }}
                              />
                            </IconButton>
                          ) : null}
                        </TableCell>
                        <TableCell component="th" scope="row" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                          {month.label}
                          {isMasterPeriod ? (
                            <Chip
                              size="small"
                              label="Periode budget"
                              sx={{
                                ml: 1,
                                height: 20,
                                fontSize: '0.6875rem',
                                fontWeight: 600,
                                color: positiveColor,
                                bgcolor: 'rgba(20, 103, 94, 0.1)',
                                borderRadius: '6px',
                              }}
                            />
                          ) : null}
                        </TableCell>
                        <TableCell align="right" data-numeric sx={{ color: hasTransactions ? 'text.primary' : 'text.disabled' }}>
                          {month.transactions.length + month.usages.length}
                        </TableCell>
                        <TableCell align="right" data-numeric sx={{ color: monthOpeningCents ? 'text.primary' : 'text.disabled' }}>
                          {monthOpeningCents ? formatBalance(monthOpeningCents) : '—'}
                        </TableCell>
                        <TableCell align="right" data-numeric sx={{ color: month.increaseCents ? positiveColor : 'text.disabled' }}>
                          {month.increaseCents ? formatSigned(month.increaseCents) : '—'}
                        </TableCell>
                        <TableCell align="right" data-numeric sx={{ color: month.decreaseCents ? negativeColor : 'text.disabled' }}>
                          {month.decreaseCents ? formatSigned(-month.decreaseCents) : '—'}
                        </TableCell>
                        <TableCell align="right" data-numeric sx={{ color: month.usageCents ? usageColor : 'text.disabled' }}>
                          {month.usageCents ? formatSigned(-month.usageCents) : '—'}
                        </TableCell>
                        <TableCell
                          align="right"
                          data-numeric
                          sx={{ fontWeight: 700, color: hasValues ? signedColor(netCents) : 'text.disabled' }}
                        >
                          {hasValues ? formatSigned(netCents) : '—'}
                        </TableCell>
                      </TableRow>
                      {hasTransactions ? (
                        <TableRow>
                          <TableCell colSpan={8} sx={{ py: '0 !important', borderBottom: isExpanded ? undefined : 0 }}>
                            <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                              <Box id={detailId} sx={{ pl: { sm: 5 } }}>
                                <MonthTransactions transactions={month.transactions} usages={month.usages} />
                              </Box>
                            </Collapse>
                          </TableCell>
                        </TableRow>
                      ) : null}
                    </Fragment>
                  )
                })}
              </TableBody>
              {showTotals ? (
                <TableFooter>
                  <TableRow>
                    <TableCell />
                    <TableCell component="th" scope="row" sx={{ color: 'text.primary' }}>Total {year}</TableCell>
                    <TableCell align="right" data-numeric sx={{ color: 'text.primary' }}>{totalCount}</TableCell>
                    <TableCell align="right" data-numeric sx={{ color: 'text.primary' }}>
                      {formatBalance(openingCents)}
                    </TableCell>
                    <TableCell align="right" data-numeric sx={{ color: positiveColor }}>
                      {formatSigned(totalIncrease)}
                    </TableCell>
                    <TableCell align="right" data-numeric sx={{ color: negativeColor }}>
                      {formatSigned(-totalDecrease)}
                    </TableCell>
                    <TableCell align="right" data-numeric sx={{ color: usageColor }}>
                      {formatSigned(-totalUsage)}
                    </TableCell>
                    <TableCell align="right" data-numeric sx={{ color: signedColor(totalNet) }}>
                      {formatSigned(totalNet)}
                    </TableCell>
                  </TableRow>
                </TableFooter>
              ) : null}
            </Table>
            {isLoading ? (
              <Box
                role="status"
                aria-label="Memuat rekap periode"
                sx={{
                  position: 'absolute',
                  inset: 0,
                  display: 'grid',
                  placeItems: 'center',
                  bgcolor: 'rgba(255, 255, 255, 0.7)',
                }}
              >
                <CircularProgress size={28} />
              </Box>
            ) : null}
          </TableContainer>

          <Typography variant="caption" component="p" color="text.secondary">
            Saldo awal = nilai budget sebelum adjustment pertama, dicatat di bulan periode master budget.
            Adjustment dihitung dari periode yang dipilih saat adjustment; pemakaian dari bulan FRP Date
            (reserve dikurangi release, termasuk FRP yang masih pending). Transfer budget tidak termasuk.
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions
        sx={{
          px: { xs: 2, sm: 2.5 },
          py: 1.5,
          borderTop: '1px solid',
          borderColor: 'divider',
          '& .MuiButton-root': { minHeight: 40, minWidth: 104, textTransform: 'none' },
        }}
      >
        <Button
          type="button"
          variant="outlined"
          onClick={onClose}
          sx={{
            bgcolor: 'common.white',
            color: 'var(--primary-blue)',
            borderColor: 'rgba(26, 42, 87, 0.14)',
            '&:hover': { bgcolor: 'rgba(24, 43, 88, 0.04)', borderColor: 'rgba(26, 42, 87, 0.22)' },
          }}
        >
          Tutup
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default DialogBudgetPeriodRecap
