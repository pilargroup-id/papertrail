import { Plus } from '../../../../../components/layoute/TemplateIcons.jsx'
import MobileFormItem from '../../../form/MobileFormItem.jsx'
import { findBudgetOption, formatBudgetValue } from '../../../form/mobileFormUtils.js'

// Budget per divisi: semua item FRP wajib memakai budget dari divisi (departemen anggaran)
// yang sama, jadi pilihan budget di satu item dibatasi ke divisi item lain yang sudah dipilih.
function getBudgetOptionsForItem(items, budgetOptions, currentIndex) {
  let lockedDepartmentId = ''

  for (let itemIndex = 0; itemIndex < items.length; itemIndex += 1) {
    if (itemIndex === currentIndex || !items[itemIndex]?.budget_id) {
      continue
    }

    const option = findBudgetOption(budgetOptions, items[itemIndex].budget_id)

    if (option?.departmentId) {
      lockedDepartmentId = String(option.departmentId)
      break
    }
  }

  if (!lockedDepartmentId) {
    return budgetOptions
  }

  return budgetOptions.filter(
    (option) => !option.departmentId || String(option.departmentId) === lockedDepartmentId,
  )
}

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
            key={`frp-item-${index}`}
            item={item}
            index={index}
            fieldErrors={fieldErrors}
            budgetOptions={getBudgetOptionsForItem(formValues.items, budgetOptions, index)}
            budgetFacts={[
              { label: 'Budget Amount', value: formatBudgetValue(selectedBudget, 'budgetAmount') },
              { label: 'Budget Remaining', value: formatBudgetValue(selectedBudget, 'budgetRemaining') },
            ]}
            currency={formValues.currency_code}
            memoPlaceholder="Keterangan item pembayaran"
            isOptionsLoading={isOptionsLoading}
            isFormDisabled={isFormDisabled}
            canRemove={formValues.items.length > 1}
            updateItemValue={updateItemValue}
            removeItem={removeItem}
          />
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
