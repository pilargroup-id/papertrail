import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import MenuItem from '@mui/material/MenuItem'
import TextField from '@mui/material/TextField'

import {
  BUDGET_STATUS_ACTIVE,
  BUDGET_STATUS_ALL,
  BUDGET_STATUS_INACTIVE,
} from './budgetFilterConstants.js'

const budgetStatusOptions = [
  { id: BUDGET_STATUS_ALL, label: 'All Status' },
  { id: BUDGET_STATUS_ACTIVE, label: 'Aktif' },
  { id: BUDGET_STATUS_INACTIVE, label: 'Nonaktif' },
]

const fieldSx = {
  '& .MuiOutlinedInput-root': { borderRadius: '8px', fontSize: '0.875rem' },
  '& .MuiInputLabel-root': { fontSize: '0.875rem' },
}

function SelectFilter({ label, allLabel, value, options, onChange }) {
  return (
    <TextField
      select
      size="small"
      label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
      sx={fieldSx}
    >
      <MenuItem value="">{allLabel}</MenuItem>
      {options.map((option) => (
        <MenuItem key={option} value={option}>
          {option}
        </MenuItem>
      ))}
    </TextField>
  )
}

function BudgetFilter({
  filters,
  budgetTypeOptions = [],
  companyOptions = [],
  departmentOptions = [],
  isActive = false,
  onFilterChange,
  onReset,
  id,
}) {
  return (
    <Box
      id={id}
      aria-label="Filter Budget"
      sx={{
        display: 'grid',
        gridTemplateColumns: '1fr',
        gap: 2,
      }}
    >
      <TextField
        select
        size="small"
        label="Status"
        value={filters.status}
        onChange={(event) => onFilterChange('status', event.target.value)}
        slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
        sx={fieldSx}
      >
        {budgetStatusOptions.map((option) => (
          <MenuItem key={option.id} value={option.id}>
            {option.label}
          </MenuItem>
        ))}
      </TextField>

      <SelectFilter
        label="Budget Type"
        allLabel="All Budget Type"
        value={filters.budgetType}
        options={budgetTypeOptions}
        onChange={(value) => onFilterChange('budgetType', value)}
      />

      <SelectFilter
        label="Company"
        allLabel="All Company"
        value={filters.company}
        options={companyOptions}
        onChange={(value) => onFilterChange('company', value)}
      />

      <SelectFilter
        label="Departemen"
        allLabel="All Departemen"
        value={filters.department}
        options={departmentOptions}
        onChange={(value) => onFilterChange('department', value)}
      />

      <TextField
        type="month"
        size="small"
        label="Periode"
        value={filters.period}
        onChange={(event) => onFilterChange('period', event.target.value)}
        slotProps={{ inputLabel: { shrink: true } }}
        sx={fieldSx}
      />

      {onReset ? (
        <Button
          variant="outlined"
          size="small"
          disabled={!isActive}
          onClick={onReset}
          sx={{ borderRadius: '8px', textTransform: 'none', fontWeight: 600 }}
        >
          Reset filter
        </Button>
      ) : null}
    </Box>
  )
}

export default BudgetFilter
