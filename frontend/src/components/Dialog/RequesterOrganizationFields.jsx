import Autocomplete from '@mui/material/Autocomplete'
import Box from '@mui/material/Box'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'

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
 * Field Company / Divisi / Kelas pembuat (context auth) untuk form create RP/FRP.
 * requesterOrganization: { departmentOptions, departmentValue, classLabel, companyOptions,
 *   companyValue, isSwitching, error, onDepartmentChange, onCompanyChange }
 */
function RequesterOrganizationFields({ requesterOrganization, isOptionsLoading, isFormDisabled }) {
  const organizationDepartmentOptions = requesterOrganization?.departmentOptions ?? []
  const organizationCompanyOptions = requesterOrganization?.companyOptions ?? []
  const canSwitchOrganizationDepartment =
    Boolean(requesterOrganization?.onDepartmentChange) && organizationDepartmentOptions.length > 1
  const canSwitchOrganizationCompany =
    Boolean(requesterOrganization?.onCompanyChange) && organizationCompanyOptions.length > 1
  const isOrganizationDisabled = isFormDisabled || Boolean(requesterOrganization?.isSwitching)

  if (!requesterOrganization) {
    return null
  }

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' },
        gap: 2,
        mb: 2,
      }}
    >
      <Autocomplete
        slots={autocompleteSlots}
        slotProps={autocompleteSlotProps}
        fullWidth
        size="small"
        disableClearable
        options={organizationCompanyOptions}
        value={getOptionByValue(organizationCompanyOptions, requesterOrganization.companyValue)}
        getOptionLabel={(option) => option?.label ?? ''}
        isOptionEqualToValue={(option, value) => String(option.value) === String(value?.value)}
        disabled={isOrganizationDisabled}
        readOnly={!canSwitchOrganizationCompany}
        forcePopupIcon={canSwitchOrganizationCompany ? 'auto' : false}
        loading={isOptionsLoading}
        noOptionsText="Company tidak ditemukan."
        onChange={(_, option) => {
          if (option && String(option.value) !== String(requesterOrganization.companyValue)) {
            requesterOrganization.onCompanyChange(option.value)
          }
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            label="Company"
            placeholder={isOptionsLoading ? 'Memuat company...' : '-'}
          />
        )}
      />

      <Autocomplete
        slots={autocompleteSlots}
        slotProps={autocompleteSlotProps}
        fullWidth
        size="small"
        disableClearable
        options={organizationDepartmentOptions}
        value={getOptionByValue(
          organizationDepartmentOptions,
          requesterOrganization.departmentValue,
        )}
        getOptionLabel={(option) => option?.label ?? ''}
        isOptionEqualToValue={(option, value) => String(option.value) === String(value?.value)}
        disabled={isOrganizationDisabled}
        readOnly={!canSwitchOrganizationDepartment}
        forcePopupIcon={canSwitchOrganizationDepartment ? 'auto' : false}
        loading={isOptionsLoading}
        noOptionsText="Divisi tidak ditemukan."
        onChange={(_, option) => {
          if (option && String(option.value) !== String(requesterOrganization.departmentValue)) {
            requesterOrganization.onDepartmentChange(option.value)
          }
        }}
        renderInput={(params) => (
          <TextField
            {...params}
            label="Divisi"
            placeholder={isOptionsLoading ? 'Memuat divisi...' : '-'}
            error={Boolean(requesterOrganization.error)}
            helperText={requesterOrganization.error || undefined}
          />
        )}
      />

      <TextField
        fullWidth
        size="small"
        label="Kelas"
        value={requesterOrganization.classLabel || ''}
        placeholder="-"
        disabled={isOrganizationDisabled}
        slotProps={{ input: { readOnly: true }, inputLabel: { shrink: true } }}
      />

      {canSwitchOrganizationCompany || canSwitchOrganizationDepartment ? (
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ gridColumn: '1 / -1', mt: -1 }}
        >
          Divisi mengikuti company terpilih. Mengganti company atau divisi juga mengganti
          context aktif Anda di aplikasi.
        </Typography>
      ) : null}
    </Box>
  )
}

export default RequesterOrganizationFields
