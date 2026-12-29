import DialogImportData from '../DialogImportData.jsx'

function DialogImportBudgets({ onClose, onImported }) {
  return (
    <DialogImportData
      title="Import Budget"
      group="budget"
      sheet="Budgets"
      templateFileName="budget-template.xlsx"
      templateHint={
        <>
          Isi sheet <strong>Budgets</strong> pakai ID dari sheet <strong>Referensi</strong>. Nama
          company/department terisi otomatis. Untuk beberapa bulan, ulangi budget_code yang sama dengan{' '}
          <strong>period_month</strong> berbeda; totalnya dijumlahkan. Budget code tidak bisa
          diubah lewat import.
        </>
      }
      fileHint={
        <>
          Budget baru dan yang sudah terdaftar dikenali otomatis dari <strong>budget_code</strong> saat
          validasi. Untuk memperbarui, cukup isi budget_code dan kolom yang ingin diubah.
        </>
      }
      validMessage="File valid dan siap diimport. Saldo dan akses dicek ulang saat import dijalankan."
      updateNoun="budget"
      onClose={onClose}
      onImported={onImported}
    />
  )
}

export default DialogImportBudgets
