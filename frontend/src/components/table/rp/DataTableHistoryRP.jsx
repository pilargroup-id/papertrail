import DataTableRp from './DataTableRp.jsx'

// Tabel History RP: RP yang sudah diproses. Kolom dan tombol aksi mengikuti DataTableRp.
function DataTableHistoryRp({ rows = [], ...props }) {
  return (
    <DataTableRp
      rows={rows}
      showRejectedReason
      tableLabel="History RP table"
      emptyMessage="Belum ada riwayat RP."
      pagination={{
        summary: `${rows.length} riwayat RP`,
        pageSize: 50,
        pageSizeOptions: [50, 100, 250, 500],
      }}
      {...props}
    />
  )
}

export default DataTableHistoryRp
