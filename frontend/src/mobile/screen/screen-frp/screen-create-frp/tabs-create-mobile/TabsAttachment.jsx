import DropdownCheckBox from '../../../../../components/forms/dropdown/DropdownCheckBox.jsx'
import DropdownSearch from '../../../../../components/forms/dropdown/DropdownSearch.jsx'
import { Eye, Trash03, Upload } from '../../../../../components/layoute/TemplateIcons.jsx'
import { MobileFormSection } from '../../../form/MobileFormScreen.jsx'

function formatFileSize(size) {
  if (!Number.isFinite(size) || size <= 0) {
    return '-'
  }

  if (size >= 1024 * 1024) {
    return `${(size / (1024 * 1024)).toFixed(2)} MB`
  }

  return `${(size / 1024).toFixed(1)} KB`
}

function MobileTabsAttachment({
  formValues,
  fieldErrors,
  isOptionsLoading,
  isFormDisabled,
  frpDocumentTypeDropdownOptions,
  attachmentDocumentTypeOptions,
  attachmentDraft,
  updateDocumentTypeIds,
  updateAttachmentDocumentType,
  updateAttachmentFile,
  removeAttachmentDraft,
  previewAttachmentDraft,
}) {
  const attachmentFiles = attachmentDraft.files ?? []

  return (
    <MobileFormSection title="Dokumen">
      <DropdownCheckBox
        label="Required Documents"
        options={frpDocumentTypeDropdownOptions}
        value={formValues.document_type_ids.map(String)}
        placeholder={isOptionsLoading ? 'Memuat document...' : 'Pilih required documents'}
        searchPlaceholder="Cari required documents..."
        emptyMessage="FRP document type aktif tidak ditemukan."
        disabled={isFormDisabled}
        error={fieldErrors.document_type_ids}
        onChange={(value) => updateDocumentTypeIds(value.map(String))}
      />
      <DropdownSearch
        label="Attachment Document Type"
        value={attachmentDraft.documentTypeId}
        options={attachmentDocumentTypeOptions}
        placeholder={isOptionsLoading ? 'Memuat document...' : 'Pilih document type'}
        searchPlaceholder="Cari document type..."
        emptyMessage="FRP document type aktif tidak ditemukan."
        required={attachmentFiles.length > 0}
        disabled={isFormDisabled}
        error={fieldErrors.attachment_document_type_id}
        onChange={updateAttachmentDocumentType}
      />

      <div className="mobile-form__upload">
        <input
          id="frp-create-attachment-file"
          type="file"
          multiple
          accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx"
          aria-describedby="frp-create-attachment-hint"
          disabled={isFormDisabled}
          onClick={(event) => {
            event.currentTarget.value = ''
          }}
          onChange={(event) => updateAttachmentFile(event.target.files)}
        />
        <label className="mobile-form__button" htmlFor="frp-create-attachment-file">
          <Upload size={18} aria-hidden="true" />
          {attachmentFiles.length > 0 ? 'Tambah file' : 'Pilih file'}
        </label>
        <p
          id="frp-create-attachment-hint"
          className={`mobile-form__hint${
            fieldErrors.attachment_file ? ' mobile-form__hint--error' : ''
          }`}
        >
          {fieldErrors.attachment_file || 'PDF, gambar, Word, atau Excel. Maksimal 10 MB per file.'}
        </p>
      </div>

      {attachmentFiles.length > 0 ? (
        <ul className="mobile-form__files">
          {attachmentFiles.map((attachment) => (
            <li key={attachment.id}>
              <div className="mobile-form__file-copy">
                <strong>{attachment.file.name}</strong>
                <span>{formatFileSize(attachment.file.size)}</span>
              </div>
              <button
                type="button"
                className="mobile-form__icon-button"
                aria-label={`Lihat ${attachment.file.name}`}
                disabled={isFormDisabled}
                onClick={() => previewAttachmentDraft(attachment.previewUrl)}
              >
                <Eye size={18} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="mobile-form__icon-button mobile-form__icon-button--danger"
                aria-label={`Hapus ${attachment.file.name}`}
                disabled={isFormDisabled}
                onClick={() => removeAttachmentDraft(attachment.id)}
              >
                <Trash03 size={18} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </MobileFormSection>
  )
}

export default MobileTabsAttachment
