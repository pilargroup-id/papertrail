import { useRef } from 'react'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'

import { ChevronLeft } from '../../../components/layoute/TemplateIcons.jsx'
import '../../../styles/template-style/MobileFormScreen.css'

// Kerangka layar form mobile: header + tab, isi yang bisa di-scroll, dan tombol aksi di bawah.
function MobileFormScreen({
  idPrefix,
  title,
  backLabel,
  tabs,
  activeTab,
  // Id tab yang masih punya field error, ditandai titik merah.
  errorTabs = [],
  summary,
  errorMessages = [],
  isSubmitting = false,
  isLoading = false,
  onTabChange,
  onClose,
  onSubmit,
  children,
}) {
  const bodyRef = useRef(null)
  const visibleErrorMessages = errorMessages.filter(Boolean)

  const handleSubmit = (event) => {
    onSubmit(event)
    // Field yang gagal validasi bisa berada di luar layar.
    requestAnimationFrame(() => {
      bodyRef.current?.querySelector('[aria-invalid="true"]')?.scrollIntoView({ block: 'center' })
    })
  }

  return (
    <form className="mobile-form" aria-label={title} onSubmit={handleSubmit}>
      <MobileFormHeader title={title} backLabel={backLabel} disabled={isSubmitting} onBack={onClose}>
        <Tabs
          className="mobile-form__tabs"
          value={activeTab}
          onChange={onTabChange}
          variant="fullWidth"
          aria-label={`Bagian ${title}`}
        >
          {tabs.map((tab) => {
            const hasError = errorTabs.includes(tab.id)

            return (
              <Tab
                key={tab.id}
                id={`${idPrefix}-tab-${tab.id}`}
                aria-controls={`${idPrefix}-panel-${tab.id}`}
                className={`mobile-form__tab${hasError ? ' mobile-form__tab--error' : ''}`}
                value={tab.id}
                label={<span>{tab.label}</span>}
                aria-label={hasError ? `${tab.label}, perlu diperbaiki` : undefined}
                disableRipple
              />
            )
          })}
        </Tabs>
      </MobileFormHeader>

      {/* key: posisi scroll kembali ke atas setiap pindah tab */}
      <div
        key={activeTab}
        ref={bodyRef}
        className="mobile-form__body"
        id={`${idPrefix}-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`${idPrefix}-tab-${activeTab}`}
      >
        {children}
      </div>

      <footer className="mobile-form__footer">
        {visibleErrorMessages.length > 0 ? (
          <div className="mobile-form__alert" role="alert">
            {visibleErrorMessages.map((message) => (
              <p key={message}>{message}</p>
            ))}
          </div>
        ) : null}
        <MobileFormSummary summary={summary} />
        <div className="mobile-form__actions">
          <button
            type="button"
            className="mobile-form__button"
            disabled={isSubmitting}
            onClick={onClose}
          >
            Batal
          </button>
          <button
            type="submit"
            className="mobile-form__button mobile-form__button--primary"
            disabled={isSubmitting || isLoading}
          >
            {isSubmitting ? 'Creating...' : isLoading ? 'Loading...' : 'Create'}
          </button>
        </div>
      </footer>
    </form>
  )
}

export function MobileFormHeader({ title, backLabel, disabled = false, onBack, children }) {
  return (
    <header className="mobile-form__header">
      <div className="mobile-form__bar">
        <button
          type="button"
          className="mobile-form__back"
          aria-label={backLabel}
          disabled={disabled}
          onClick={onBack}
        >
          <ChevronLeft size={22} aria-hidden="true" />
        </button>
        <h2 className="mobile-form__title">{title}</h2>
      </div>
      {children}
    </header>
  )
}

export function MobileFormSummary({ summary }) {
  return summary ? (
    <div className="mobile-form__summary" aria-live="polite">
      <span>{summary.label}</span>
      <strong>{summary.value}</strong>
    </div>
  ) : null
}

export function MobileFormSection({ title, action, children }) {
  return (
    <section className="mobile-form__section">
      <div className="mobile-form__section-header">
        <h3>{title}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}

export function MobileFormFacts({ rows }) {
  return (
    <dl className="mobile-form__facts">
      {rows.map((row) => (
        <div key={row.label}>
          <dt>{row.label}</dt>
          <dd>{row.value || '-'}</dd>
        </div>
      ))}
    </dl>
  )
}

export function MobileRequesterSection({ requesterInfo, isLoading }) {
  const getValue = (value) => value || (isLoading ? 'Memuat...' : '-')

  return (
    <MobileFormSection title="Pemohon">
      <MobileFormFacts
        rows={[
          { label: 'Company', value: getValue(requesterInfo.company) },
          { label: 'Division', value: getValue(requesterInfo.division) },
          { label: 'Request By', value: getValue(requesterInfo.request_by) },
        ]}
      />
    </MobileFormSection>
  )
}

export default MobileFormScreen
