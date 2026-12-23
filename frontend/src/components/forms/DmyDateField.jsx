import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import TextField from '@mui/material/TextField'
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined'

import { useDmyDateInput } from './useDmyDateInput.js'

// Input tanggal yang selalu tampil dd/mm/yyyy; nilai tetap YYYY-MM-DD.

/** TextField MUI dengan tampilan dd/mm/yyyy dan tombol kalender. */
function DmyDateField({ value, onChange, disabled = false, slotProps = {}, ...props }) {
  const { text, handleTextChange, handleBlur, openPicker, pickerProps } = useDmyDateInput(
    value,
    onChange,
  )

  return (
    <TextField
      {...props}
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
          endAdornment: (
            <InputAdornment position="end" sx={{ position: 'relative' }}>
              <IconButton
                size="small"
                edge="end"
                aria-label="Pilih tanggal"
                disabled={disabled}
                onClick={openPicker}
              >
                <CalendarMonthOutlinedIcon fontSize="small" />
              </IconButton>
              <input {...pickerProps} disabled={disabled} />
            </InputAdornment>
          ),
        },
      }}
    />
  )
}

export default DmyDateField
