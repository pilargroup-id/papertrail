import Box from '@mui/material/Box'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import TextField from '@mui/material/TextField'
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined'

import { useDmyDateInput } from './useDmyDateInput.js'

// Input tanggal yang selalu tampil dd/mm/yyyy; nilai tetap YYYY-MM-DD.

/** TextField MUI dengan tampilan dd/mm/yyyy dan tombol kalender. */
function DmyDateField({
  value,
  onChange,
  label,
  disabled = false,
  // Keterangan format kecil di samping label.
  showFormatHint = true,
  slotProps = {},
  ...props
}) {
  const { text, handleTextChange, handleBlur, openPicker, pickerProps } = useDmyDateInput(
    value,
    onChange,
  )
  const isReadOnly = Boolean(slotProps.input?.readOnly)
  const isPickerDisabled = disabled || isReadOnly

  return (
    <TextField
      {...props}
      label={
        label && showFormatHint ? (
          <>
            {label}{' '}
            <Box
              component="span"
              sx={{ fontSize: '0.75em', fontWeight: 400, color: 'text.secondary' }}
            >
              (dd/mm/yyyy)
            </Box>
          </>
        ) : (
          label
        )
      }
      disabled={disabled}
      value={text}
      placeholder="dd/mm/yyyy"
      onChange={handleTextChange}
      onBlur={handleBlur}
      slotProps={{
        ...slotProps,
        inputLabel: { shrink: true, ...slotProps.inputLabel },
        htmlInput: { inputMode: 'numeric', maxLength: 10, ...slotProps.htmlInput },
        input: {
          ...slotProps.input,
          endAdornment: isReadOnly ? undefined : (
            <InputAdornment position="end" sx={{ position: 'relative' }}>
              <IconButton
                size="small"
                edge="end"
                aria-label="Pilih tanggal"
                disabled={isPickerDisabled}
                onClick={openPicker}
              >
                <CalendarMonthOutlinedIcon fontSize="small" />
              </IconButton>
              <input {...pickerProps} disabled={isPickerDisabled} />
            </InputAdornment>
          ),
        },
      }}
    />
  )
}

export default DmyDateField
