import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import api from '../../../services/api.js'
import { createRequesterOrganization } from '../../../services/organizationContext.js'
import TextField from '../../forms/TextField.jsx'
import DropdownCheckBox from '../../forms/dropdown/DropdownCheckBox.jsx'
import { Users01, XClose } from '../../layoute/TemplateIcons.jsx'

const initialFormValues = {
  name: '',
  company_ids: [],
}

function getResponseData(response) {
  return response?.data?.data ?? response?.data ?? response ?? {}
}

function DialogEditVendor({
  isOpen = false,
  eyebrow = 'Vendor',
  title = 'Edit Vendor',
  user = null,
  vendor = null,
  onClose,
  onUpdated,
}) {
  const [formValues, setFormValues] = useState(initialFormValues)
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [companyOptions, setCompanyOptions] = useState([])
  const [otherCompanyNames, setOtherCompanyNames] = useState([])
  // 'loading' | 'ready' | 'error'. Simpan hanya aktif saat 'ready' agar relasi lama tidak tertimpa.
  const [companyStatus, setCompanyStatus] = useState('loading')
  const resolvedVendor = vendor ?? user
  const resolvedVendorId = resolvedVendor?.id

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

    setFormValues((currentValues) => ({
      ...currentValues,
      name: resolvedVendor?.name ?? '',
    }))
    setFieldErrors({})
    setSubmitError('')

    return undefined
  }, [isOpen, resolvedVendor])

  useEffect(() => {
    if (!isOpen) {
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

  // Opsi hanya company milik user (auth/me); relasi vendor saat ini diambil dari detail vendor.
  useEffect(() => {
    if (!isOpen || resolvedVendorId === undefined || resolvedVendorId === null) {
      return undefined
    }

    const controller = new AbortController()
    const { signal } = controller

    async function loadCompanies() {
      setCompanyStatus('loading')
      setCompanyOptions([])
      setOtherCompanyNames([])
      setFormValues((currentValues) => ({ ...currentValues, company_ids: [] }))

      try {
        const [userResponse, vendorResponse] = await Promise.all([
          api.auth.me({ signal }),
          api.vendors.detail(resolvedVendorId, {}, { signal }),
        ])

        if (signal.aborted) {
          return
        }

        const authUser = getResponseData(userResponse)
        const { companyOptions: options } = createRequesterOrganization(authUser, {
          company: authUser.company,
        })
        const allowedIds = new Set(options.map((option) => option.value))
        const links = getResponseData(vendorResponse).companies

        if (!Array.isArray(links)) {
          throw new Error('Gagal memuat data company vendor.')
        }

        const isAllowed = (link) => allowedIds.has(String(link.company_id))

        setCompanyOptions(options)
        setOtherCompanyNames(
          links
            .filter((link) => !isAllowed(link))
            .map((link) => link.company_name_snapshot || `Company #${link.company_id}`),
        )
        setFormValues((currentValues) => ({
          ...currentValues,
          company_ids: links.filter(isAllowed).map((link) => String(link.company_id)),
        }))
        setCompanyStatus('ready')
      } catch (error) {
        if (error.name !== 'AbortError' && !signal.aborted) {
          setCompanyStatus('error')
          setFieldErrors((currentErrors) => ({
            ...currentErrors,
            company_ids: error.message || 'Gagal memuat data company.',
          }))
        }
      }
    }

    loadCompanies()

    return () => controller.abort()
  }, [isOpen, resolvedVendorId])

  const handleSubmit = async (event) => {
    event.preventDefault()

    const vendorId = resolvedVendor?.id
    const normalizedName = formValues.name.trim()

    if (vendorId === undefined || vendorId === null) {
      setSubmitError('Data vendor tidak ditemukan.')
      return
    }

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
      const response = await api.vendors.update(vendorId, {
        name: normalizedName,
        company_ids: formValues.company_ids,
      })

      await onUpdated?.(response)
      onClose?.()
    } catch (error) {
      setSubmitError(error.message || 'Gagal memperbarui vendor.')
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
        aria-labelledby="dialog-edit-vendor-title"
        onClick={(event) => event.stopPropagation()}
      >
        <form onSubmit={handleSubmit}>
          <div className="dashboard-popup__header">
            <div>
              <p className="dashboard-popup__eyebrow">{eyebrow}</p>
              <h2 className="dashboard-popup__title" id="dialog-edit-vendor-title">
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
                        placeholder={companyStatus === 'loading' ? 'Memuat company...' : 'Pilih company'}
                        hideSearch
                        inlineMenu
                        emptyMessage="Company tidak ditemukan."
                        helperText={
                          otherCompanyNames.length > 0
                            ? `Juga terhubung ke ${otherCompanyNames.join(', ')} (di luar akses Anda, tidak berubah).`
                            : 'Vendor hanya dapat dipakai pada company yang dipilih.'
                        }
                        required
                        disabled={companyStatus !== 'ready' || isSubmitting}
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
              disabled={isSubmitting || companyStatus !== 'ready'}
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

export default DialogEditVendor
