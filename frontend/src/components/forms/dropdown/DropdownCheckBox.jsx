import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { Check, ChevronDown, SearchMd } from '../../layoute/TemplateIcons.jsx'

function normalizeOption(option) {
  if (typeof option === 'string' || typeof option === 'number') {
    return {
      value: option,
      label: option,
    }
  }

  return option
}

function getOptionRenderKey(option, index) {
  return `${String(option?.value ?? option?.label ?? 'option')}-${index}`
}

function DropdownCheckBox({
  id,
  label,
  helperText,
  error,
  options = [],
  value = [],
  placeholder = 'Pilih beberapa data',
  searchPlaceholder = 'Cari data...',
  emptyMessage = 'Data tidak ditemukan.',
  disabled = false,
  required = false,
  hideSearch = false,
  className = '',
  maxVisibleValues = 2,
  // Opsional: menu dirender di dalam alur layout (mendorong konten di bawahnya), bukan melayang.
  inlineMenu = false,
  onChange,
}) {
  const generatedId = useId()
  const buttonId = id ?? `dropdown-checkbox-${generatedId}`
  const menuId = `${buttonId}-menu`
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const rootRef = useRef(null)
  const menuRef = useRef(null)
  const triggerRef = useRef(null)
  const [menuStyle, setMenuStyle] = useState(null)
  const normalizedOptions = useMemo(() => options.map(normalizeOption), [options])
  const selectedValues = Array.isArray(value) ? value : []
  const selectedOptions = normalizedOptions.filter((option) => selectedValues.includes(option.value))
  const message = typeof error === 'string' ? error : helperText
  const messageId = message ? `${buttonId}-message` : undefined
  const hasError = Boolean(error)

  const filteredOptions = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()

    if (!normalizedQuery) {
      return normalizedOptions
    }

    return normalizedOptions.filter((option) =>
      [option.label, option.description]
        .filter(Boolean)
        .some((text) => String(text).toLowerCase().includes(normalizedQuery)),
    )
  }, [normalizedOptions, query])

  useEffect(() => {
    const handlePointerDown = (event) => {
      if (
        !rootRef.current?.contains(event.target) &&
        !menuRef.current?.contains(event.target)
      ) {
        setOpen(false)
        setQuery('')
      }
    }

    // Menutup menu inline menggeser layout. Tunggu sampai click agar tombol di bawahnya
    // tidak bergeser di antara pointerdown dan pointerup (click jadi tidak terkirim).
    const eventName = inlineMenu ? 'click' : 'pointerdown'

    document.addEventListener(eventName, handlePointerDown, inlineMenu)

    return () => {
      document.removeEventListener(eventName, handlePointerDown, inlineMenu)
    }
  }, [inlineMenu])

  useEffect(() => {
    if (!open || inlineMenu || typeof window === 'undefined') {
      return undefined
    }

    const updateMenuPosition = () => {
      const triggerRect = triggerRef.current?.getBoundingClientRect()

      if (!triggerRect) {
        return
      }

      const offset = 8
      const minMenuHeight = 160
      const viewportPadding = 16
      const availableBelow = window.innerHeight - triggerRect.bottom - viewportPadding - offset
      const availableAbove = triggerRect.top - viewportPadding - offset
      const shouldOpenUp = availableBelow < minMenuHeight && availableAbove > availableBelow

      if (shouldOpenUp) {
        setMenuStyle({
          left: triggerRect.left,
          width: triggerRect.width,
          bottom: Math.max(viewportPadding, window.innerHeight - triggerRect.top + offset),
          maxHeight: Math.max(minMenuHeight, availableAbove),
        })
        return
      }

      setMenuStyle({
        left: triggerRect.left,
        width: triggerRect.width,
        top: triggerRect.bottom + offset,
        maxHeight: Math.max(minMenuHeight, availableBelow),
      })
    }

    updateMenuPosition()
    window.addEventListener('resize', updateMenuPosition)
    window.addEventListener('scroll', updateMenuPosition, true)

    return () => {
      window.removeEventListener('resize', updateMenuPosition)
      window.removeEventListener('scroll', updateMenuPosition, true)
    }
  }, [open, inlineMenu])

  // Menu inline bisa berada di luar area scroll dialog pada layar pendek.
  useEffect(() => {
    if (open && inlineMenu) {
      menuRef.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [open, inlineMenu])

  const selectedLabel = selectedOptions
    .slice(0, maxVisibleValues)
    .map((option) => option.label)
    .join(', ')
  const hiddenSelectedCount = Math.max(0, selectedOptions.length - maxVisibleValues)

  const updateSelectedValues = (nextValues) => {
    const nextOptions = normalizedOptions.filter((option) => nextValues.includes(option.value))
    onChange?.(nextValues, nextOptions)
  }

  const toggleOption = (option) => {
    if (option.disabled) {
      return
    }

    const exists = selectedValues.includes(option.value)
    const nextValues = exists
      ? selectedValues.filter((currentValue) => currentValue !== option.value)
      : [...selectedValues, option.value]

    updateSelectedValues(nextValues)
  }

  const wrapperClassName = [
    'form-dropdown',
    'form-dropdown--checkbox',
    open ? 'form-dropdown--open' : '',
    hasError ? 'form-dropdown--error' : '',
    disabled ? 'form-dropdown--disabled' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  const menu = open ? (
    <div
      className={`form-dropdown__menu form-dropdown__menu--${inlineMenu ? 'inline' : 'portal'}`}
      id={menuId}
      ref={menuRef}
      role="listbox"
      aria-labelledby={buttonId}
      aria-multiselectable="true"
      style={inlineMenu ? undefined : menuStyle}
    >
      {hideSearch ? null : (
        <div className="form-dropdown__search">
          <SearchMd className="form-dropdown__search-icon" size={17} />
          <input
            className="form-dropdown__search-input"
            type="search"
            value={query}
            placeholder={searchPlaceholder}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      )}

      {selectedOptions.length > 0 ? (
        <button className="form-dropdown__clear-action" type="button" onClick={() => updateSelectedValues([])}>
          Clear selected
        </button>
      ) : null}

      <div className="form-dropdown__items">
        {filteredOptions.length > 0 ? (
          filteredOptions.map((option, index) => {
            const selected = selectedValues.includes(option.value)

            return (
              <button
                className={`form-dropdown__item form-dropdown__item--checkbox${
                  selected ? ' form-dropdown__item--selected' : ''
                }`}
                type="button"
                role="option"
                aria-selected={selected}
                disabled={option.disabled}
                key={getOptionRenderKey(option, index)}
                onClick={() => toggleOption(option)}
              >
                <span className="form-dropdown__checkbox-mark" aria-hidden="true">
                  {selected ? <Check size={14} /> : null}
                </span>
                <span className="form-dropdown__item-copy">
                  <span>{option.label}</span>
                  {option.description ? <small>{option.description}</small> : null}
                </span>
              </button>
            )
          })
        ) : (
          <div className="form-dropdown__empty">{emptyMessage}</div>
        )}
      </div>
    </div>
  ) : null

  return (
    <div className={wrapperClassName} ref={rootRef}>
      {label ? (
        <label className="form-control__label" htmlFor={buttonId}>
          <span>{label}</span>
          {required ? <span className="form-control__required">*</span> : null}
        </label>
      ) : null}

      <button
        id={buttonId}
        className="form-dropdown__trigger"
        type="button"
        ref={triggerRef}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={menuId}
        aria-invalid={hasError || undefined}
        aria-describedby={messageId}
        disabled={disabled}
        onClick={() => {
          if (open) {
            setQuery('')
          }

          setOpen((currentValue) => !currentValue)
        }}
      >
        <span className={selectedOptions.length > 0 ? 'form-dropdown__value' : 'form-dropdown__placeholder'}>
          {selectedOptions.length > 0
            ? `${selectedLabel}${hiddenSelectedCount > 0 ? ` +${hiddenSelectedCount}` : ''}`
            : placeholder}
        </span>
        <ChevronDown className="form-dropdown__chevron" size={18} />
      </button>

      {inlineMenu ? menu : null}
      {!inlineMenu && menu && menuStyle ? createPortal(menu, document.body) : null}

      {message ? (
        <p className="form-control__message" id={messageId}>
          {message}
        </p>
      ) : null}
    </div>
  )
}

export default DropdownCheckBox
