import TextField from '../../../../../components/forms/TextField.jsx'
import { Plus } from '../../../../../components/layoute/TemplateIcons.jsx'
import MobileFormItem from '../../../form/MobileFormItem.jsx'
import { findBudgetOption, formatBudgetValue } from '../../../form/mobileFormUtils.js'

function MobileTabsItems({
  formValues,
  fieldErrors,
  isOptionsLoading,
  isFormDisabled,
  budgetOptions,
  updateItemValue,
  removeItem,
  addItem,
}) {
  return (
    <>
      {formValues.items.map((item, index) => {
        const selectedBudget = findBudgetOption(budgetOptions, item.budget_id)

        return (
          <MobileFormItem
            key={`rp-item-${index}`}
            item={item}
            index={index}
            fieldErrors={fieldErrors}
            budgetOptions={budgetOptions}
            budgetFacts={[
              { label: 'Budget Remaining', value: formatBudgetValue(selectedBudget, 'budgetRemaining') },
            ]}
            quantityLabel="Qty"
            quantityMin="1"
            valueMin="1"
            memoPlaceholder="Keterangan item pembelian"
            isOptionsLoading={isOptionsLoading}
            isFormDisabled={isFormDisabled}
            canRemove={formValues.items.length > 1}
            updateItemValue={updateItemValue}
            removeItem={removeItem}
          >
            <TextField
              label="Purchase Link"
              value={item.purchase_link}
              placeholder="https://"
              inputMode="url"
              disabled={isFormDisabled}
              error={fieldErrors[`items.${index}.purchase_link`]}
              onChange={(event) => updateItemValue(index, 'purchase_link', event.target.value)}
            />
          </MobileFormItem>
        )
      })}

      <div className="mobile-form__add">
        <button
          type="button"
          className="mobile-form__button"
          disabled={isFormDisabled}
          onClick={addItem}
        >
          <Plus size={16} aria-hidden="true" />
          Add Item
        </button>
        {fieldErrors.items ? <p className="form-control__message">{fieldErrors.items}</p> : null}
      </div>
    </>
  )
}

export default MobileTabsItems
