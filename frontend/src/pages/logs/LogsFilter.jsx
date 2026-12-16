import { useState } from 'react'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import MenuItem from '@mui/material/MenuItem'
import TextField from '@mui/material/TextField'

import ButtonFilterFrp from '../../components/button/button-frp/ButtonFilterFrp.jsx'

const fieldSx = {
  '& .MuiOutlinedInput-root': { borderRadius: '8px', fontSize: '0.875rem' },
  '& .MuiInputLabel-root': { fontSize: '0.875rem' },
}

// Tombol + drawer filter log. fields: { name, label, type?: 'select' | 'date' | 'month', options? }
function LogsFilter({ dialogId, dialogLabel, fields, filters, isActive, onFilterChange, onReset }) {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <ButtonFilterFrp
      label={isOpen ? 'Tutup filter' : 'Buka filter'}
      dialogId={dialogId}
      dialogLabel={dialogLabel}
      isOpen={isOpen}
      isActive={isActive}
      onClose={() => setIsOpen(false)}
      onClick={() => setIsOpen((current) => !current)}
    >
      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr', gap: 2 }}>
        {fields.map(({ name, label, type = 'select', options = [] }) => {
          const isSelect = type === 'select'

          return (
            <TextField
              key={name}
              select={isSelect}
              type={isSelect ? undefined : type}
              size="small"
              label={label}
              value={filters[name]}
              onChange={(event) => onFilterChange(name, event.target.value)}
              slotProps={{
                inputLabel: { shrink: true },
                ...(isSelect ? { select: { displayEmpty: true } } : {}),
              }}
              sx={fieldSx}
            >
              {isSelect
                ? [
                    <MenuItem key="" value="">{`All ${label}`}</MenuItem>,
                    ...options.map((option) => (
                      <MenuItem key={option.value} value={option.value}>
                        {option.label}
                      </MenuItem>
                    )),
                  ]
                : null}
            </TextField>
          )
        })}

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
    </ButtonFilterFrp>
  )
}

export default LogsFilter
