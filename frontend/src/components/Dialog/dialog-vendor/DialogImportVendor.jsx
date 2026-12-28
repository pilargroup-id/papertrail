import DialogImportData from '../DialogImportData.jsx'

function DialogImportVendor({ onClose, onImported }) {
  return (
    <DialogImportData
      title="Import Vendor"
      group="vendor_banking"
      sheet="Vendors"
      templateFileName="vendor-template.xlsx"
      templateHint={
        <>
          Isi <strong>name</strong>, <strong>is_active</strong> (1 aktif, 0 nonaktif), dan{' '}
          <strong>company_ids</strong> pakai ID dari sheet <strong>Referensi</strong>. Lebih dari satu
          company dipisah koma.
        </>
      }
      fileHint={
        <>
          Jika <strong>company_ids</strong> kosong, vendor baru terhubung ke company aktif Anda. Vendor yang
          sudah terdaftar dikenali dari <strong>name</strong>; relasi company lamanya tidak dihapus.
        </>
      }
      validMessage="File valid dan siap diimport. Akses dicek ulang saat import dijalankan."
      updateNoun="vendor"
      onClose={onClose}
      onImported={onImported}
    />
  )
}

export default DialogImportVendor
