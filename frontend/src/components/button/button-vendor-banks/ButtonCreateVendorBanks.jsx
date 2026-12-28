import { useState } from 'react'
import Button from '@mui/material/Button'
import AddRoundedIcon from '@mui/icons-material/AddRounded'

import DialogCreateVendorBanks from '../../Dialog/dialog-vendor-banks/DialogCreateVendorBanks.jsx'
import { createButtonSx } from '../createButtonStyles.js'

function ButtonCreateVendorBanks({
  children = 'Create Vendor Banks',
  onClick,
  dialogProps = {},
  sx,
  ...buttonProps
}) {
  const [isDialogOpen, setIsDialogOpen] = useState(false)

  const handleOpenDialog = (event) => {
    onClick?.(event)

    if (!event.defaultPrevented) {
      setIsDialogOpen(true)
    }
  }

  return (
    <>
      <Button
        variant="contained"
        startIcon={<AddRoundedIcon />}
        onClick={handleOpenDialog}
        aria-haspopup="dialog"
        aria-expanded={isDialogOpen}
        sx={[
          createButtonSx,
          ...(Array.isArray(sx) ? sx : [sx]),
        ]}
        {...buttonProps}
      >
        {children}
      </Button>

      <DialogCreateVendorBanks
        {...dialogProps}
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
      />
    </>
  )
}

export default ButtonCreateVendorBanks
