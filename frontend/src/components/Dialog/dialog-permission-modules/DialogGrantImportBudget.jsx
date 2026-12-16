import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'

import api from '../../../services/api.js'
import DropdownSearch from '../../forms/dropdown/DropdownSearch.jsx'
import { findOption, getRowsFromResponse, mapUserOptions } from './permissionModuleFormUtils.js'

// Dirender hanya saat dibuka, jadi state form selalu mulai dari kosong.
function DialogGrantImportBudget({ activeUserIds, onClose, onGranted }) {
  const [userId, setUserId] = useState('')
  const [userOptions, setUserOptions] = useState([])
  const [isOptionsLoading, setIsOptionsLoading] = useState(true)
  const [optionsError, setOptionsError] = useState('')
  const [fieldError, setFieldError] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    const controller = new AbortController()

    async function loadUsers() {
      try {
        const response = await api.directory.users.list(undefined, { signal: controller.signal })

        if (!controller.signal.aborted) {
          setUserOptions(mapUserOptions(getRowsFromResponse(response)))
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setOptionsError(error.message || 'Gagal memuat pilihan user.')
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsOptionsLoading(false)
        }
      }
    }

    loadUsers()

    return () => controller.abort()
  }, [])

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isSubmitting, onClose])

  // User yang aksesnya sudah aktif tidak perlu didaftarkan lagi.
  const availableUserOptions = useMemo(
    () => userOptions.filter((option) => !activeUserIds.has(option.value)),
    [activeUserIds, userOptions],
  )

  const handleSubmit = async (event) => {
    event.preventDefault()

    const selectedUser = findOption(availableUserOptions, userId)

    if (!selectedUser) {
      setFieldError('User wajib dipilih.')
      return
    }

    setSubmitError('')
    setIsSubmitting(true)

    try {
      await api.budgetImportUsers.set({
        user_id: selectedUser.value,
        username: selectedUser.meta.username,
        name: selectedUser.meta.name,
        is_active: 1,
      })
      onGranted()
    } catch (error) {
      setSubmitError(error.message || 'Gagal memberikan akses import budget.')
      setIsSubmitting(false)
    }
  }

  const isFormDisabled = isSubmitting || isOptionsLoading

  return createPortal(
    <div
      className="dashboard-popup-overlay"
      role="presentation"
      onClick={isSubmitting ? undefined : onClose}
    >
      <div
        className="dashboard-popup register-user-popup entity-form-popup entity-form-popup--budget-type"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-grant-import-budget-title"
        onClick={(event) => event.stopPropagation()}
      >
        <form onSubmit={handleSubmit}>
          <div className="dashboard-popup__header">
            <div>
              <p className="dashboard-popup__eyebrow">Permission Management</p>
              <h2 className="dashboard-popup__title" id="dialog-grant-import-budget-title">
                Tambah Akses Import Budget
              </h2>
            </div>
          </div>

          <div className="dashboard-popup__body">
            <div className="register-user-popup__layout">
              <div className="register-user-popup__main">
                <div className="register-user-popup__form">
                  <DropdownSearch
                    label="User"
                    value={userId}
                    options={availableUserOptions}
                    placeholder={isOptionsLoading ? 'Memuat user...' : 'Pilih user'}
                    searchPlaceholder="Cari user..."
                    emptyMessage="User tidak ditemukan."
                    helperText="User terpilih dapat memvalidasi dan menjalankan import budget."
                    required
                    disabled={isFormDisabled}
                    error={fieldError}
                    onChange={(value) => {
                      setUserId(value ?? '')
                      setFieldError('')
                    }}
                  />

                  {optionsError ? <p className="form-control__message">{optionsError}</p> : null}
                  {submitError ? <p className="form-control__message">{submitError}</p> : null}
                </div>
              </div>
            </div>
          </div>

          <div className="dashboard-popup__actions">
            <button
              type="button"
              className="dashboard-popup__button dashboard-popup__button--secondary"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Batal
            </button>
            <button
              type="submit"
              className="dashboard-popup__button dashboard-popup__button--primary"
              disabled={isFormDisabled}
            >
              {isSubmitting ? 'Menyimpan...' : isOptionsLoading ? 'Memuat...' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  )
}

export default DialogGrantImportBudget
