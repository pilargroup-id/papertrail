import { useId, useRef, useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import Typography from '@mui/material/Typography'
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined'
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded'
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded'
import TableViewRoundedIcon from '@mui/icons-material/TableViewRounded'

import api from '../../../services/api.js'

const DATA_EXCHANGE_GROUP = 'budget'
const DATA_EXCHANGE_OPTIONS = { sheet: 'Budgets' }
const EXPORT_ALL = 'all'
const EXPORT_PERIOD = 'period'

const exportOptions = [
  {
    key: EXPORT_ALL,
    label: 'Semua data budget',
    description: 'Format Excel untuk impor ulang',
    icon: TableViewRoundedIcon,
  },
  {
    key: EXPORT_PERIOD,
    label: 'Rekap semua periode',
    description: 'Ringkasan bulanan dan mutasi',
    icon: CalendarMonthRoundedIcon,
  },
]

function getTimestamp() {
  const now = new Date()
  const pad = (value) => String(value).padStart(2, '0')

  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

function ButtonExportBudgets({
  children = 'Export',
  onClick,
  onExported,
  onPeriodExported,
  onError,
  departmentId,
  sx,
  disabled,
}) {
  const buttonId = useId()
  const menuId = useId()
  const [isExporting, setIsExporting] = useState(false)
  const [menuAnchor, setMenuAnchor] = useState(null)
  const busy = useRef(false)
  const isMenuOpen = Boolean(menuAnchor)

  const runExport = async (key, event) => {
    setMenuAnchor(null)
    onClick?.(event)

    if (event?.defaultPrevented || busy.current) {
      return
    }

    busy.current = true
    setIsExporting(true)

    try {
      if (key === EXPORT_PERIOD) {
        const blob = await api.budgets.exportPeriod({ department_id: departmentId ?? undefined })
        downloadBlob(blob, `budget-semua-periode-${getTimestamp()}.xlsx`)
        onPeriodExported?.()
      } else {
        const blob = await api.dataExchange.export(DATA_EXCHANGE_GROUP, DATA_EXCHANGE_OPTIONS)
        downloadBlob(blob, `budget-export-${getTimestamp()}.xlsx`)
        onExported?.()
      }
    } catch (error) {
      onError?.(error)
    } finally {
      busy.current = false
      setIsExporting(false)
    }
  }

  return (
    <>
      <Button
        id={buttonId}
        variant="outlined"
        disabled={disabled}
        aria-disabled={isExporting || undefined}
        aria-busy={isExporting}
        aria-haspopup="menu"
        aria-controls={isMenuOpen ? menuId : undefined}
        aria-expanded={isMenuOpen}
        onClick={(event) => {
          if (!busy.current) {
            setMenuAnchor(event.currentTarget)
          }
        }}
        startIcon={isExporting ? <CircularProgress size={16} color="inherit" /> : <FileDownloadOutlinedIcon />}
        endIcon={
          isExporting ? null : (
            <KeyboardArrowDownRoundedIcon
              sx={{ transition: 'transform 0.2s ease', transform: isMenuOpen ? 'rotate(180deg)' : 'none' }}
            />
          )
        }
        sx={[
          {
            height: 44,
            minWidth: 118,
            px: 2.25,
            borderRadius: '8px',
            textTransform: 'none',
            fontSize: '0.875rem',
            fontWeight: 600,
            whiteSpace: 'nowrap',
            bgcolor: isMenuOpen ? 'rgba(42, 157, 143, 0.06)' : 'common.white',
            color: 'var(--accent-teal-dark)',
            borderColor: isMenuOpen ? 'var(--accent-teal-dark)' : 'var(--accent-teal)',
            transition: 'transform 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease',
            '& .MuiButton-endIcon': { ml: 0.5, mr: -0.75 },
            '&:hover': {
              bgcolor: 'rgba(42, 157, 143, 0.06)',
              borderColor: 'var(--accent-teal-dark)',
              transform: 'translateY(-1px)',
            },
            '&:active': {
              transform: 'translateY(0)',
            },
            '&:focus-visible': {
              boxShadow: '0 0 0 4px rgba(42, 157, 143, 0.18)',
            },
            '&[aria-disabled="true"]': {
              bgcolor: 'common.white',
              color: 'text.secondary',
              borderColor: 'divider',
              cursor: 'default',
              transform: 'none',
            },
          },
          ...(Array.isArray(sx) ? sx : [sx]),
        ]}
      >
        {isExporting ? 'Mengunduh…' : children}
      </Button>

      <Menu
        anchorEl={menuAnchor}
        open={isMenuOpen}
        onClose={() => setMenuAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          // MUI positions the menu using the button's already-scaled viewport coordinates.
          root: { sx: { zoom: 'calc(1 / var(--app-zoom-scale, 1))' } },
          list: {
            id: menuId,
            'aria-labelledby': buttonId,
            sx: {
              py: 0.5,
              '& .MuiMenuItem-root + .MuiMenuItem-root': { borderTop: '1px solid', borderColor: 'divider' },
            },
          },
          paper: {
            elevation: 0,
            sx: {
              mt: 0.75,
              width: 280,
              maxWidth: 'calc(100% - 32px)',
              borderRadius: '8px',
              border: '1px solid',
              borderColor: 'divider',
              boxShadow: '0 6px 18px rgba(26, 42, 87, 0.12)',
            },
          },
        }}
      >
        {exportOptions.map(({ key, label, description, icon: Icon }) => (
          <MenuItem
            key={key}
            onClick={(event) => runExport(key, event)}
            disableRipple
            sx={{
              gap: 1.5,
              minHeight: 60,
              px: 1.75,
              py: 1,
              whiteSpace: 'normal',
              fontFamily: 'inherit',
              '&:hover, &.Mui-focusVisible': { bgcolor: 'rgba(42, 157, 143, 0.08)' },
              '&.Mui-focusVisible': {
                outline: '2px solid var(--accent-teal-dark)',
                outlineOffset: '-2px',
              },
            }}
          >
            <Icon sx={{ fontSize: 20, flexShrink: 0, color: 'text.secondary' }} />
            <Box component="span" sx={{ display: 'grid', gap: 0.25 }}>
              <Typography
                component="span"
                sx={{
                  fontFamily: 'inherit',
                  fontSize: '0.875rem',
                  fontWeight: 700,
                  lineHeight: 1.4,
                  color: 'var(--primary-blue)',
                }}
              >
                {label}
              </Typography>
              <Typography
                component="span"
                sx={{ fontFamily: 'inherit', fontSize: '0.75rem', lineHeight: 1.4, color: 'text.secondary' }}
              >
                {description}
              </Typography>
            </Box>
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}

export default ButtonExportBudgets
