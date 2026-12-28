// Style tombol Create untuk halaman master Vendor, Banks, dan Vendor Banks.
export const createButtonSx = {
  height: 44,
  minWidth: 118,
  px: 2.25,
  borderRadius: '8px',
  textTransform: 'none',
  fontSize: '0.875rem',
  fontWeight: 600,
  whiteSpace: 'nowrap',
  color: 'common.white',
  bgcolor: 'var(--accent-teal)',
  boxShadow: '0 10px 22px rgba(42, 157, 143, 0.26)',
  transition: 'transform 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease',
  '&:hover': {
    bgcolor: 'var(--accent-teal-dark)',
    boxShadow: '0 14px 28px rgba(42, 157, 143, 0.32)',
    transform: 'translateY(-1px)',
  },
  '&:active': {
    transform: 'translateY(0)',
  },
  '&:focus-visible': {
    boxShadow: '0 0 0 4px rgba(42, 157, 143, 0.18), 0 14px 28px rgba(42, 157, 143, 0.32)',
  },
}
