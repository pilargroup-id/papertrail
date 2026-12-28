import { Plus } from '../../../components/layoute/TemplateIcons.jsx'

function MobileButtonCreate({
  label = 'Create',
  className = '',
  type = 'button',
  ...buttonProps
}) {
  const buttonClassName = ['frp-mobile-create-button', className].filter(Boolean).join(' ')

  return (
    <button
      type={type}
      className={buttonClassName}
      {...buttonProps}
    >
      <Plus size={16} aria-hidden="true" />
      {label}
    </button>
  )
}

export default MobileButtonCreate
