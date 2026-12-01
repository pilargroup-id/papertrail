import Button from '@mui/material/Button'
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined'

import { exportRowsToXlsx } from '../../services/exportXlsx.js'

// Export baris yang sedang tampil di tabel (sudah terfilter) ke .xlsx.
function ButtonExportRows({
  children = 'Export',
  rows = [],
  columns,
  sheetName = 'Data',
  fileName = 'export',
  onExported,
  onError,
  disabled,
  sx,
  ...buttonProps
}) {
  const isEmpty = !Array.isArray(rows) || rows.length === 0

  const handleExport = () => {
    try {
      exportRowsToXlsx({ columns, rows, sheetName, fileName })
      onExported?.(rows.length)
    } catch (error) {
      onError?.(error)
    }
  }

  return (
    <Button
      variant="outlined"
      startIcon={<FileDownloadOutlinedIcon />}
      onClick={handleExport}
      disabled={disabled || isEmpty}
      title={isEmpty ? 'Tidak ada data untuk diexport' : `Export ${rows.length} data ke Excel`}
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
      {children}
    </Button>
  )
}

export default ButtonExportRows
