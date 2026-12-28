import { useState } from 'react'
import Button from '@mui/material/Button'
import AddRoundedIcon from '@mui/icons-material/AddRounded'

import DialogCreateBanks from '../../Dialog/dialog-banks/DialogCreateBanks.jsx'
import { createButtonSx } from '../createButtonStyles.js'

function ButtonCreateBanks({
  children = 'Create',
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

      <DialogCreateBanks
        {...dialogProps}
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
      />
    </>
  )
}

export default ButtonCreateBanks
