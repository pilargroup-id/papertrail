// Aturan Divisi Pemroses RP (dipakai form Buat RP & Edit RP).
// Bila "Untuk Divisi" (target budget, hanya bisa beda dengan aturan CROSS_BUDGET) berbeda dari
// divisi pembuat (divisi auth/RP), Divisi Pemroses hanya boleh divisi pembuat itu sendiri.
// Contoh: login IT (cross budget) + "Untuk Divisi" GOSAVE E-COM -> Divisi Pemroses hanya IT.
// Backend menegakkan aturan yang sama (assertProcessDepartmentRule di rp.service.js).
// IT/HCGA juga dicocokkan lewat kode/nama (ID mengikuti backend: HCGA=1, IT=8).
const PROCESS_LOCKED_DEPARTMENTS = [
  { key: 'IT', ids: ['8'], codes: ['IT', 'SIT'], names: ['IT'] },
  { key: 'HCGA', ids: ['1'], codes: ['HCGA'], names: ['HCGA'] },
]

function normalize(value) {
  return String(value ?? '').trim().toUpperCase()
}

function normalizeId(value) {
  return String(value ?? '').trim()
}

export function getProcessLockedDepartmentKey({ id, code, name } = {}) {
  const normalizedId = normalizeId(id)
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
 * Divisi pemroses yang diwajibkan, atau null bila bebas.
 * requester & target: { id, code, name } department.
 * Hasil: { id, key, code, name, label } (label untuk pesan, mis. "IT").
 */
export function getRequiredProcess(requester = {}, target = {}) {
  const requesterId = normalizeId(requester.id)
  const targetId = normalizeId(target.id)

  if (!requesterId || !targetId || requesterId === targetId) {
    return null
  }

  const key = getProcessLockedDepartmentKey(requester)

  return {
    id: requesterId,
    key,
    code: requester.code ?? '',
    name: requester.name ?? '',
    label: key || requester.code || requester.name || `Divisi #${requesterId}`,
  }
}

function isProcessOption(option, requiredProcess) {
  if (normalizeId(option.value) === requiredProcess.id) {
    return true
  }

  return Boolean(
    requiredProcess.key &&
      getProcessLockedDepartmentKey({ id: option.value, code: option.code, name: option.name }) ===
        requiredProcess.key,
  )
}

export function getDestinationOptionsForProcess(destinationOptions, requiredProcess) {
  if (!requiredProcess) {
    return destinationOptions
  }

  return destinationOptions.filter((option) => isProcessOption(option, requiredProcess))
}

export function isDestinationAllowed(destinationOptions, requiredProcess, destinationId) {
  if (!requiredProcess) {
    return true
  }

  return getDestinationOptionsForProcess(destinationOptions, requiredProcess).some(
    (option) => String(option.value) === String(destinationId),
  )
}

// Saat aturan aktif, Divisi Pemroses dipaksa ke divisi yang diizinkan (auto-pilih).
export function applyProcessRestriction(values, requiredProcess, destinationOptions) {
  if (!requiredProcess) {
    return values
  }

  const currentValue = values.destination_department_id

  if (currentValue !== '' && isDestinationAllowed(destinationOptions, requiredProcess, currentValue)) {
    return values
  }

  const allowedOptions = getDestinationOptionsForProcess(destinationOptions, requiredProcess)

  return { ...values, destination_department_id: allowedOptions[0]?.value ?? '' }
}
