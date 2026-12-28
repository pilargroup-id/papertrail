import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import api from '../../../services/api.js'
import { createRequesterOrganization } from '../../../services/organizationContext.js'
import { Users01, XClose } from '../../layoute/TemplateIcons.jsx'
import TextField from '../../forms/TextField.jsx'
import DropdownCheckBox from '../../forms/dropdown/DropdownCheckBox.jsx'

const initialFormValues = {
  name: '',
  company_ids: [],
}

function getAuthUser(response) {
  return response?.data?.data ?? response?.data ?? response ?? {}
}

function DialogCreateVendor({
  isOpen = false,
  eyebrow = 'Vendor',
  title = 'Create New Vendor',
  onClose,
  onCreated,
}) {
  const [formValues, setFormValues] = useState(initialFormValues)
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [companyOptions, setCompanyOptions] = useState([])
  const [isCompaniesLoading, setIsCompaniesLoading] = useState(false)

  const updateValue = (fieldName, value) => {
    setFormValues((currentValues) => ({
      ...currentValues,
      [fieldName]: value,
    }))

    setFieldErrors((currentErrors) => {
      if (!currentErrors[fieldName]) {
        return currentErrors
      }

      return {
        ...currentErrors,
        [fieldName]: '',
      }
    })
  }

  useEffect(() => {
    if (!isOpen) {
      setFormValues(initialFormValues)
      setFieldErrors({})
      setSubmitError('')
      setIsSubmitting(false)
      return undefined
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose?.()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, onClose])

  // Backend hanya menerima company yang terdaftar pada auth/me user.
  useEffect(() => {
    if (!isOpen) {
      return undefined
    }

    const controller = new AbortController()

    async function loadCompanies() {
      setIsCompaniesLoading(true)
      setCompanyOptions([])

      try {
        const user = getAuthUser(await api.auth.me({ signal: controller.signal }))

        if (controller.signal.aborted) {
          return
        }

        const organization = createRequesterOrganization(user, { company: user.company })

        setCompanyOptions(organization.companyOptions)
        setFormValues((currentValues) => ({
          ...currentValues,
          company_ids: organization.companyValue ? [organization.companyValue] : [],
        }))
      } catch (error) {
        if (error.name !== 'AbortError' && !controller.signal.aborted) {
          setFieldErrors((currentErrors) => ({
            ...currentErrors,
            company_ids: error.message || 'Gagal memuat data company.',
          }))
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsCompaniesLoading(false)
        }
      }
    }

    loadCompanies()

    return () => controller.abort()
  }, [isOpen])

  const handleSubmit = async (event) => {
    event.preventDefault()

    const normalizedName = formValues.name.trim()

    const nextErrors = {}

    if (!normalizedName) {
      nextErrors.name = 'Nama vendor wajib diisi.'
    } else if (normalizedName.length > 255) {
      nextErrors.name = 'Nama vendor maksimal 255 karakter.'
    }

    if (formValues.company_ids.length === 0) {
      nextErrors.company_ids = 'Pilih minimal satu company.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      return
    }

    setFieldErrors({})
    setSubmitError('')
    setIsSubmitting(true)

    try {
      const response = await api.vendors.create({
        name: normalizedName,
        company_ids: formValues.company_ids,
      })

      await onCreated?.(response)
      onClose?.()
    } catch (error) {
      setSubmitError(error.message || 'Gagal membuat vendor.')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isOpen) {
    return null
  }

  if (typeof document === 'undefined') {
    return null
  }

  const dialogNode = (
    <div className="dashboard-popup-overlay" role="presentation" onClick={onClose}>
      <div
        className="dashboard-popup register-user-popup entity-form-popup entity-form-popup--vendor"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-create-vendor-title"
        onClick={(event) => event.stopPropagation()}
      >
        <form onSubmit={handleSubmit}>
          <div className="dashboard-popup__header">
            <div>
              <p className="dashboard-popup__eyebrow">{eyebrow}</p>
              <h2 className="dashboard-popup__title" id="dialog-create-vendor-title">
                {title}
              </h2>
            </div>

            <button
              type="button"
              className="dashboard-popup__close"
              aria-label="Tutup dialog"
              onClick={onClose}
              disabled={isSubmitting}
            >
              <XClose size={18} />
            </button>
          </div>

          <div className="dashboard-popup__body">
            <div className="register-user-popup__layout">
              <div className="register-user-popup__main">
                <div className="register-user-popup__form">
                  <div className="register-user-popup__grid">
                    <div className="register-user-popup__field register-user-popup__field--full">
                      <TextField
                        label="Nama Vendor"
                        value={formValues.name}
                        placeholder="Masukkan nama vendor"
                        leftIcon={Users01}
                        required
                        disabled={isSubmitting}
                        error={fieldErrors.name}
                        onChange={(event) => updateValue('name', event.target.value)}
                      />
                    </div>

                    <div className="register-user-popup__field register-user-popup__field--full">
                      <DropdownCheckBox
                        label="Company"
                        options={companyOptions}
                        value={formValues.company_ids}
                        placeholder={isCompaniesLoading ? 'Memuat company...' : 'Pilih company'}
                        hideSearch
                        inlineMenu
                        emptyMessage="Company tidak ditemukan."
                        helperText="Vendor hanya dapat dipakai pada company yang dipilih."
                        required
                        disabled={isCompaniesLoading || isSubmitting}
                        error={fieldErrors.company_ids}
                        onChange={(value) => updateValue('company_ids', value)}
                      />
                    </div>
                  </div>

                  {submitError ? (
                    <p className="entity-form-popup__error" role="alert">
                      {submitError}
                    </p>
                  ) : null}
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
              disabled={isSubmitting || isCompaniesLoading}
            >
              {isSubmitting ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )

  return createPortal(dialogNode, document.body)
}

export default DialogCreateVendor
