const MAX_CODE_LENGTH = 50

// Contoh: "Bank Central Asia" -> BCA, "Bank Mandiri" -> MANDIRI, "CIMB Niaga" -> CIMBNIAGA.
export function buildBankCode(name) {
  const words = (
    String(name ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .match(/[A-Z0-9]+/g) ?? []
  ).filter((word) => !['PT', 'TBK', 'PERSERO'].includes(word))

  const hasBankPrefix = words[0] === 'BANK' && words.length > 1
  const mainWords = hasBankPrefix ? words.slice(1) : words
  const useInitials = mainWords.length > (hasBankPrefix ? 1 : 2)
  const code = useInitials ? words.map((word) => word[0]).join('') : mainWords.join('')

  return code.slice(0, MAX_CODE_LENGTH)
}

// Menambahkan akhiran angka bila kode sudah dipakai bank lain: BCA -> BCA2 -> BCA3.
export function getAvailableBankCode(baseCode, banks) {
  const usedCodes = new Set(banks.map((bank) => String(bank?.code ?? '').toUpperCase()))
  let code = baseCode

  for (let number = 2; usedCodes.has(code); number += 1) {
    const suffix = String(number)
    code = `${baseCode.slice(0, MAX_CODE_LENGTH - suffix.length)}${suffix}`
  }

  return code
}

export function hasBankName(name, banks) {
  const normalizedName = name.trim().toLowerCase()

  return banks.some((bank) => String(bank?.name ?? '').trim().toLowerCase() === normalizedName)
}
