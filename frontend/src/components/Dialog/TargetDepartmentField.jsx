import Autocomplete from '@mui/material/Autocomplete'
import TextField from '@mui/material/TextField'

import {
  autocompleteSlotProps,
  autocompleteSlots,
} from './dialog-frp/tabs-create-frp/autocompleteStyles.js'

function getOptionByValue(options, value) {
  if (value === undefined || value === null || value === '') {
    return null
  }

  return options.find((option) => String(option.value) === String(value)) ?? null
}

/**
 * Select Target Department (pemilik budget item) untuk form FRP/RP.
 * Terkunci jika department aktif tidak punya rule CROSS_BUDGET pada modul tersebut.
 */
function TargetDepartmentField({
  options = [],
  value = '',
  isLocked = false,
  isLoading = false,
  disabled = false,
  error = '',
  onChange,
  label = 'Target Department',
  placeholder,
  helperText,
  sx,
}) {
  const defaultHelperText = isLocked
    ? 'Mengikuti department aktif Anda (tidak memiliki akses CROSS_BUDGET).'
    : 'Pilihan budget item mengikuti target department ini. Mengganti target akan mengosongkan budget item.'

  return (
    <Autocomplete
      slots={autocompleteSlots}
      slotProps={autocompleteSlotProps}
      fullWidth
      size="small"
      disableClearable
      options={options}
      value={getOptionByValue(options, value)}
      getOptionLabel={(option) => option?.label ?? ''}
      isOptionEqualToValue={(option, selected) => String(option.value) === String(selected?.value)}
      disabled={disabled || isLocked || isLoading}
      loading={isLoading}
      onChange={(_, option) => onChange?.(option)}
      sx={{ maxWidth: { sm: 'calc(50% - 8px)' }, ...sx }}
      renderInput={(params) => (
        <TextField
          {...params}
          required
          label={label}
          placeholder={
            placeholder ?? (isLoading ? 'Memuat target department...' : 'Pilih target department')
          }
          error={Boolean(error)}
          helperText={error || helperText || defaultHelperText}
        />
      )}
    />
  )
}

export default TargetDepartmentField
