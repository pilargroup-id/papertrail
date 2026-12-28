import TextArea from '../../../components/forms/TextArea.jsx'
import TextField from '../../../components/forms/TextField.jsx'
import DropdownSearch from '../../../components/forms/dropdown/DropdownSearch.jsx'
import { Trash03 } from '../../../components/layoute/TemplateIcons.jsx'
import { MobileFormFacts, MobileFormSection } from './MobileFormScreen.jsx'
import { formatCurrency, isIntegerInputValue, preventNonIntegerInput } from './mobileFormUtils.js'

// Satu item pada form create FRP / RP mobile.
function MobileFormItem({
  item,
  index,
  fieldErrors,
  budgetOptions,
  budgetFacts,
  currency = 'IDR',
  quantityLabel = 'Quantity',
  quantityMin = '0',
  valueMin = '0',
  memoPlaceholder,
  isOptionsLoading,
  isFormDisabled,
  canRemove,
  updateItemValue,
  removeItem,
  children,
}) {
  const getError = (fieldName) => fieldErrors[`items.${index}.${fieldName}`] || undefined

  return (
    <MobileFormSection
      title={`Item ${index + 1}`}
      action={
        canRemove ? (
          <button
            type="button"
            className="mobile-form__icon-button mobile-form__icon-button--danger"
            aria-label={`Hapus item ${index + 1}`}
            disabled={isFormDisabled}
            onClick={() => removeItem(index)}
          >
            <Trash03 size={18} aria-hidden="true" />
          </button>
        ) : null
      }
    >
      <DropdownSearch
        label="Budget"
        value={item.budget_id}
        options={budgetOptions}
        placeholder={isOptionsLoading ? 'Memuat budget...' : 'Pilih budget'}
        searchPlaceholder="Cari budget..."
        emptyMessage="Budget aktif tidak ditemukan."
        required
        disabled={isFormDisabled}
        error={getError('budget_id')}
        onChange={(value) => updateItemValue(index, 'budget_id', value)}
      />
      {item.budget_id ? <MobileFormFacts rows={budgetFacts} /> : null}

      <div className="mobile-form__row mobile-form__row--quantity">
        <TextField
          label={quantityLabel}
          value={item.quantity}
          placeholder="1"
          type="number"
          inputMode="numeric"
          pattern="[0-9]*"
          min={quantityMin}
          step="1"
          required
          disabled={isFormDisabled}
          error={getError('quantity')}
          onKeyDown={preventNonIntegerInput}
          onPaste={(event) => {
            if (!isIntegerInputValue(event.clipboardData.getData('text'))) {
              event.preventDefault()
            }
          }}
          onChange={(event) => {
            if (isIntegerInputValue(event.target.value)) {
              updateItemValue(index, 'quantity', event.target.value)
            }
          }}
        />
        <TextField
          label="Estimasi Value"
          value={item.unit_price}
          placeholder="0"
          type="number"
          inputMode="numeric"
          min={valueMin}
          step="1"
          required
          disabled={isFormDisabled}
          error={getError('unit_price')}
          helperText={item.unit_price ? formatCurrency(item.unit_price, currency) : undefined}
          onChange={(event) => updateItemValue(index, 'unit_price', event.target.value)}
        />
      </div>

      {children}

      <TextArea
        label="Memo"
        value={item.memo}
        placeholder={memoPlaceholder}
        rows={2}
        required
        disabled={isFormDisabled}
        error={getError('memo')}
        onChange={(event) => updateItemValue(index, 'memo', event.target.value)}
      />
    </MobileFormSection>
  )
}

export default MobileFormItem
