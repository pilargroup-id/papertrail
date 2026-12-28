import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import MenuItem from '@mui/material/MenuItem'
import TextField from '@mui/material/TextField'

const fieldSx = {
  '& .MuiOutlinedInput-root': { borderRadius: '8px', fontSize: '0.875rem' },
  '& .MuiInputLabel-root': { fontSize: '0.875rem' },
}

// fields: [{ name, label, allLabel, options: [{ value, label }] }]
function VendorMasterFilter({ fields, filters, isActive = false, onFilterChange, onReset }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: '1fr', gap: 2 }}>
      {fields.map((field) => (
        <TextField
          key={field.name}
          select
          size="small"
          label={field.label}
          value={filters[field.name]}
          onChange={(event) => onFilterChange(field.name, event.target.value)}
          slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
          sx={fieldSx}
        >
          <MenuItem value="">{field.allLabel}</MenuItem>
          {field.options.map((option) => (
            <MenuItem key={option.value} value={option.value}>
              {option.label}
            </MenuItem>
          ))}
        </TextField>
      ))}

      <Button
        variant="outlined"
        size="small"
        disabled={!isActive}
        onClick={onReset}
        sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
      >
        Reset filter
      </Button>
    </Box>
  )
}

export default VendorMasterFilter
