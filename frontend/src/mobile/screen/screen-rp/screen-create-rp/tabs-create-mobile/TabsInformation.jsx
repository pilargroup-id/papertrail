import TextArea from '../../../../../components/forms/TextArea.jsx'
import TextField from '../../../../../components/forms/TextField.jsx'
import { MobileFormSection, MobileRequesterSection } from '../../../form/MobileFormScreen.jsx'

function MobileTabsInformation({
  requesterInfo,
  isOptionsLoading,
  isFormDisabled,
  formValues,
  fieldErrors,
  updateValue,
}) {
  return (
    <>
      <MobileRequesterSection requesterInfo={requesterInfo} isLoading={isOptionsLoading} />

      <MobileFormSection title="Detail Dokumen">
        <TextField
          label="RP Date"
          type="date"
          value={formValues.date_required}
          required
          disabled={isFormDisabled}
          error={fieldErrors.date_required}
          onChange={(event) => updateValue('date_required', event.target.value)}
        />
        <TextArea
          label="Description"
          value={formValues.description}
          placeholder="Keperluan pembelian"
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
