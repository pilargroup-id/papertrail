import { useRef, useState } from 'react'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined'

import api from '../../../services/api.js'

const DATA_EXCHANGE_GROUP = 'budget'
const DATA_EXCHANGE_OPTIONS = { sheet: 'Budgets' }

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
  onError,
  sx,
  disabled,
  ...buttonProps
}) {
  const [isExporting, setIsExporting] = useState(false)
  const busy = useRef(false)

  const handleExport = async (event) => {
    onClick?.(event)

    if (event.defaultPrevented || busy.current) {
      return
    }

    busy.current = true
    setIsExporting(true)

    try {
      const blob = await api.dataExchange.export(DATA_EXCHANGE_GROUP, DATA_EXCHANGE_OPTIONS)
      downloadBlob(blob, `budget-export-${getTimestamp()}.xlsx`)
      onExported?.()
    } catch (error) {
      onError?.(error)
    } finally {
      busy.current = false
      setIsExporting(false)
    }
  }

  return (
    <Button
      variant="outlined"
      startIcon={
        isExporting ? <CircularProgress size={16} color="inherit" /> : <FileDownloadOutlinedIcon />
      }
      onClick={handleExport}
      disabled={disabled || isExporting}
      aria-busy={isExporting}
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
          bgcolor: 'common.white',
          color: 'var(--accent-teal-dark)',
          borderColor: 'var(--accent-teal)',
          transition: 'transform 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease',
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
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
      {...buttonProps}
    >
      {isExporting ? 'Mengunduh…' : children}
    </Button>
  )
}

export default ButtonExportBudgets
