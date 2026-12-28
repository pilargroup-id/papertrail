import TextField from '../../../../../components/forms/TextField.jsx'
import Dropdown from '../../../../../components/forms/dropdown/Dropdown.jsx'
import DropdownSearch from '../../../../../components/forms/dropdown/DropdownSearch.jsx'
import { MobileFormSection } from '../../../form/MobileFormScreen.jsx'

const currencyOptions = [
  { value: 'IDR', label: 'IDR' },
  { value: 'USD', label: 'USD' },
  { value: 'SGD', label: 'SGD' },
  { value: 'EUR', label: 'EUR' },
]

function MobileTabsVendor({
  formValues,
  fieldErrors,
  isOptionsLoading,
  isFormDisabled,
  vendorOptions,
  filteredVendorBankOptions,
  paymentMethodOptions,
  updateValue,
  handleVendorBankChange,
}) {
  return (
    <>
      <MobileFormSection title="Vendor & Rekening">
        <DropdownSearch
          label="Vendor"
          value={formValues.vendor_id}
          options={vendorOptions}
          placeholder={isOptionsLoading ? 'Memuat vendor...' : 'Pilih vendor'}
          searchPlaceholder="Cari vendor..."
          emptyMessage="Vendor aktif tidak ditemukan."
          required
          disabled={isFormDisabled}
          error={fieldErrors.vendor_id}
          onChange={(value) => {
            updateValue('vendor_id', value)
            updateValue('vendor_bank_account_id', '')
          }}
        />
        <DropdownSearch
          label="Vendor Bank Account"
          value={formValues.vendor_bank_account_id}
          options={filteredVendorBankOptions}
          placeholder={isOptionsLoading ? 'Memuat rekening...' : 'Pilih rekening vendor'}
          searchPlaceholder="Cari rekening vendor..."
          emptyMessage="Rekening vendor aktif tidak ditemukan."
          disabled={isFormDisabled}
          error={fieldErrors.vendor_bank_account_id}
          onChange={handleVendorBankChange}
        />
        <TextField
          label="Destination Bank"
          value={formValues.destination_bank_name}
          placeholder="Contoh: BCA"
          required
          disabled={isFormDisabled}
          error={fieldErrors.destination_bank_name}
          onChange={(event) => updateValue('destination_bank_name', event.target.value)}
        />
        <TextField
          label="Destination Account"
          value={formValues.destination_bank_account}
          placeholder="Nomor rekening"
          required
          disabled={isFormDisabled}
          error={fieldErrors.destination_bank_account}
          onChange={(event) => updateValue('destination_bank_account', event.target.value)}
        />
        <TextField
          label="Destination Account Name"
          value={formValues.destination_bank_account_name}
          placeholder="Nama pemilik rekening"
          required
          disabled={isFormDisabled}
          error={fieldErrors.destination_bank_account_name}
          onChange={(event) => updateValue('destination_bank_account_name', event.target.value)}
        />
      </MobileFormSection>

      <MobileFormSection title="Pembayaran">
        <DropdownSearch
          label="Payment Method"
          value={formValues.payment_method_id}
          options={paymentMethodOptions}
          placeholder={isOptionsLoading ? 'Memuat payment method...' : 'Pilih payment method'}
          searchPlaceholder="Cari payment method..."
          emptyMessage="Payment method aktif tidak ditemukan."
          required
          disabled={isFormDisabled}
          error={fieldErrors.payment_method_id}
          onChange={(value) => updateValue('payment_method_id', value)}
        />
        <TextField
          label="Payment Date"
          type="date"
          value={formValues.payment_date}
          required
          disabled={isFormDisabled}
          error={fieldErrors.payment_date}
          onChange={(event) => updateValue('payment_date', event.target.value)}
        />
        <div className="mobile-form__row">
          <Dropdown
            label="Currency"
            value={formValues.currency_code}
            options={currencyOptions}
            placeholder="Pilih currency"
            required
            disabled={isFormDisabled}
            error={fieldErrors.currency_code}
            onChange={(value) => updateValue('currency_code', value)}
          />
          <TextField
            label="Exchange Rate"
            value={formValues.exchange_rate}
            placeholder="1"
            type="number"
            min="0"
            step="0.0001"
            required
            disabled={isFormDisabled}
            error={fieldErrors.exchange_rate}
            onChange={(event) => updateValue('exchange_rate', event.target.value)}
          />
        </div>
      </MobileFormSection>
    </>
  )
}

export default MobileTabsVendor
