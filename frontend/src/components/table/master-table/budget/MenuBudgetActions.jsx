import Box from '@mui/material/Box'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'

/** Dropdown aksi budget. `actions`: [{ key, label, description, icon, disabled, onClick }] */
function MenuBudgetActions({ anchorEl, open, actions = [], onClose }) {
  return (
    <Menu
      anchorEl={anchorEl}
      open={open}
      onClose={onClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      transformOrigin={{ vertical: 'top', horizontal: 'left' }}
      slotProps={{
        // Posisi dari MUI memakai koordinat viewport tombol yang sudah terkena zoom aplikasi.
        root: { sx: { zoom: 'calc(1 / var(--app-zoom-scale, 1))' } },
        list: { 'aria-label': 'Aksi budget', sx: { p: 0.5 } },
        paper: {
          elevation: 0,
          sx: {
            mt: 0.75,
            width: 264,
            maxWidth: 'calc(100% - 32px)',
            borderRadius: '8px',
            border: '1px solid',
            borderColor: 'divider',
            boxShadow: '0 6px 18px rgba(26, 42, 87, 0.12)',
          },
        },
      }}
    >
      {actions.map(({ key, label, description, icon: Icon, disabled, onClick }) => (
        <MenuItem
          key={key}
          disabled={disabled}
          disableRipple
          onClick={onClick}
          sx={{
            gap: 1.5,
            minHeight: 52,
            px: 1.25,
            py: 0.75,
            borderRadius: '6px',
            whiteSpace: 'normal',
            fontFamily: 'inherit',
            '&:hover, &.Mui-focusVisible': { bgcolor: 'rgba(42, 157, 143, 0.08)' },
          }}
        >
          <Box component="span" sx={{ display: 'inline-flex', flexShrink: 0, color: 'text.secondary' }}>
            <Icon size={18} aria-hidden="true" />
          </Box>
          <Box component="span" sx={{ display: 'grid', minWidth: 0, lineHeight: 1.4 }}>
            <Box component="span" sx={{ fontSize: '0.8125rem', fontWeight: 700, color: 'var(--primary-blue)' }}>
              {label}
            </Box>
            <Box component="span" sx={{ fontSize: '0.75rem', color: 'text.secondary' }}>
              {description}
            </Box>
          </Box>
        </MenuItem>
      ))}
    </Menu>
  )
}

export default MenuBudgetActions
