import TextArea from '../../../../../components/forms/TextArea.jsx'
import TextField from '../../../../../components/forms/TextField.jsx'
import DropdownSearch from '../../../../../components/forms/dropdown/DropdownSearch.jsx'
import { MobileFormSection, MobileRequesterSection } from '../../../form/MobileFormScreen.jsx'

function MobileTabsInformation({
  requesterInfo,
  isOptionsLoading,
  isFormDisabled,
  formValues,
  fieldErrors,
  externalDocumentTypeOptions,
  updateValue,
}) {
  return (
    <>
      <MobileRequesterSection requesterInfo={requesterInfo} isLoading={isOptionsLoading} />

      <MobileFormSection title="Detail Dokumen">
        <TextField
          label="FRP Date"
          type="date"
          value={formValues.frp_date}
          required
          disabled={isFormDisabled}
          error={fieldErrors.frp_date}
          onChange={(event) => updateValue('frp_date', event.target.value)}
        />
        <TextField
          label="Internal PO Number"
          value={formValues.internal_po_number}
          placeholder="Opsional"
          disabled={isFormDisabled}
          error={fieldErrors.internal_po_number}
          onChange={(event) => updateValue('internal_po_number', event.target.value)}
        />
        <DropdownSearch
          label="External Document Type"
          value={formValues.external_document_type_id}
          options={externalDocumentTypeOptions}
          placeholder={isOptionsLoading ? 'Memuat document type...' : 'Pilih document type'}
          searchPlaceholder="Cari document type..."
          emptyMessage="External document type aktif tidak ditemukan."
          required
          disabled={isFormDisabled}
          error={fieldErrors.external_document_type_id}
          onChange={(value) => updateValue('external_document_type_id', value)}
        />
        <TextField
          label="External Document Number"
          value={formValues.external_document_number}
          placeholder="Nomor invoice atau dokumen"
          required
          disabled={isFormDisabled}
          error={fieldErrors.external_document_number}
          onChange={(event) => updateValue('external_document_number', event.target.value)}
        />
        <TextArea
          label="Description"
          value={formValues.description}
          placeholder="Keperluan pembayaran"
          rows={3}
          required
          disabled={isFormDisabled}
          error={fieldErrors.description}
          onChange={(event) => updateValue('description', event.target.value)}
        />
      </MobileFormSection>
    </>
  )
}

export default MobileTabsInformation
