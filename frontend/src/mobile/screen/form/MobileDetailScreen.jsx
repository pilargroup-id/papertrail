import { Eye } from '../../../components/layoute/TemplateIcons.jsx'
import {
  MobileFormFacts,
  MobileFormHeader,
  MobileFormSection,
  MobileFormSummary,
} from './MobileFormScreen.jsx'

// Kerangka layar detail mobile, satu gaya dengan MobileFormScreen (create FRP / RP).
function MobileDetailScreen({ title, backLabel, summary, errorMessage, onBack, children }) {
  return (
    <section className="mobile-form" aria-label={`Detail ${title}`}>
      <MobileFormHeader title={title} backLabel={backLabel} onBack={onBack} />

      <div className="mobile-form__body">
        {errorMessage ? (
          <div className="mobile-form__alert mobile-form__alert--body" role="alert">
            <p>{errorMessage}</p>
          </div>
        ) : null}
        {children}
      </div>

      <footer className="mobile-form__footer">
        <MobileFormSummary summary={summary} />
      </footer>
    </section>
  )
}

// fields: [[label, value], ...]
export function MobileDetailFields({ fields }) {
  return <MobileFormFacts rows={fields.map(([label, value]) => ({ label, value }))} />
}

export function MobileDetailText({ label, value }) {
  return (
    <div className="mobile-form__text">
      {label ? <span>{label}</span> : null}
      <p>{value || '-'}</p>
    </div>
  )
}

// items: [{ id, title, subtitle, amount, fields, texts: [[label, value], ...] }]
export function MobileDetailItems({ items, isLoading, emptyMessage }) {
  return (
    <MobileFormSection title={isLoading ? 'Items' : `Items (${items.length})`}>
      {items.length > 0 ? (
        <ul className="mobile-form__items">
          {items.map((item) => (
            <li key={item.id}>
              <div className="mobile-form__item-header">
                <strong>{item.title}</strong>
                <strong>{item.amount}</strong>
              </div>
              <p className="mobile-form__item-subtitle">{item.subtitle}</p>
              <MobileDetailFields fields={item.fields} />
              {item.texts.map(([label, value]) => (
                <MobileDetailText key={label} label={label} value={value} />
              ))}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mobile-form__hint">{emptyMessage}</p>
      )}
    </MobileFormSection>
  )
}

// files: [{ id, name, meta, disabled, onOpen }]
export function MobileDetailAttachments({ fields, files, errorMessage }) {
  return (
    <MobileFormSection title={`Attachment (${files.length})`}>
      <MobileDetailFields fields={fields} />
      {files.length > 0 ? (
        <ul className="mobile-form__files">
          {files.map((file) => (
            <li key={file.id}>
              <button
                type="button"
                className="mobile-form__file-button"
                aria-label={`Lihat ${file.name}`}
                disabled={file.disabled}
                onClick={file.onOpen}
              >
                <span className="mobile-form__file-copy">
                  <strong>{file.name}</strong>
                  {file.meta ? <span>{file.meta}</span> : null}
                </span>
                <Eye size={18} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mobile-form__hint">Belum ada attachment.</p>
      )}
      {errorMessage ? (
        <p className="mobile-form__hint mobile-form__hint--error" role="alert">
          {errorMessage}
        </p>
      ) : null}
    </MobileFormSection>
  )
}

export default MobileDetailScreen
