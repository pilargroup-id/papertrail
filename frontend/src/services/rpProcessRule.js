// Aturan Divisi Pemroses RP IT <-> HCGA (dipakai form Buat RP & Edit RP).
// - Pembuat (divisi auth/RP) IT + "Untuk Divisi" HCGA  -> Divisi Pemroses hanya IT.
// - Pembuat HCGA + "Untuk Divisi" IT                    -> Divisi Pemroses hanya HCGA.
// Backend menegakkan aturan yang sama (assertProcessDepartmentRule di rp.service.js).
// Dicocokkan lewat ID department, kode, atau nama (ID mengikuti backend: HCGA=1, IT=8).
const PROCESS_LOCKED_DEPARTMENTS = [
  { key: 'IT', ids: ['8'], codes: ['IT', 'SIT'], names: ['IT'] },
  { key: 'HCGA', ids: ['1'], codes: ['HCGA'], names: ['HCGA'] },
]

function normalize(value) {
  return String(value ?? '').trim().toUpperCase()
}

export function getProcessLockedDepartmentKey({ id, code, name } = {}) {
  const normalizedId = String(id ?? '').trim()
  const normalizedCode = normalize(code)
  const normalizedName = normalize(name)
  const match = PROCESS_LOCKED_DEPARTMENTS.find(
    (department) =>
      (normalizedId && department.ids.includes(normalizedId)) ||
      (normalizedCode && department.codes.includes(normalizedCode)) ||
      (normalizedName && department.names.includes(normalizedName)),
  )

  return match?.key ?? ''
}

/**
 * Key divisi pemroses yang diwajibkan ('IT' / 'HCGA'), atau '' bila bebas.
 * requester & target: { id, code, name } department.
 */
export function getRequiredProcessKey(requester = {}, target = {}) {
  const requesterKey = getProcessLockedDepartmentKey(requester)
  const targetKey = getProcessLockedDepartmentKey(target)

  return requesterKey && targetKey && requesterKey !== targetKey ? requesterKey : ''
}

export function getDestinationOptionsForProcess(destinationOptions, processKey) {
  if (!processKey) {
    return destinationOptions
  }

  return destinationOptions.filter(
    (option) =>
      getProcessLockedDepartmentKey({ id: option.value, code: option.code, name: option.name }) ===
      processKey,
  )
}

export function isDestinationAllowed(destinationOptions, processKey, destinationId) {
  if (!processKey) {
    return true
  }

  return getDestinationOptionsForProcess(destinationOptions, processKey).some(
    (option) => String(option.value) === String(destinationId),
  )
}

// Saat aturan aktif, Divisi Pemroses dipaksa ke divisi yang diizinkan (auto-pilih).
export function applyProcessRestriction(values, processKey, destinationOptions) {
  if (!processKey) {
    return values
  }

  const currentValue = values.destination_department_id

  if (currentValue !== '' && isDestinationAllowed(destinationOptions, processKey, currentValue)) {
    return values
  }

  const allowedOptions = getDestinationOptionsForProcess(destinationOptions, processKey)

  return { ...values, destination_department_id: allowedOptions[0]?.value ?? '' }
}
