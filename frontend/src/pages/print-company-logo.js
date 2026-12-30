import pkpPrintLogo from '../images/print/pkp-print.svg'
import pksPrintLogo from '../images/print/pks-print.svg'
import pnmPrintLogo from '../images/print/pnm-print.svg'

// height: logo PKS berbentuk lingkaran, jadi perlu lebih tinggi agar tetap terbaca.
const COMPANY_LOGOS = [
  { code: 'PNM', name: 'pilar niaga makmur', src: pnmPrintLogo, height: 24 },
  { code: 'PKP', name: 'pilar kargo perkasa', src: pkpPrintLogo, height: 24 },
  { code: 'PKS', name: 'pilar karang samudra', src: pksPrintLogo, height: 48 },
]

// Dipakai untuk company yang belum punya logo print.
const DEFAULT_LOGO = COMPANY_LOGOS[0]

function normalize(value) {
  return String(value ?? '').trim().toLowerCase()
}

function findCompanyLogo(detail) {
  const code = normalize(detail?.company_code_snapshot || detail?.company_code)
  const name = normalize(detail?.company_name_snapshot || detail?.company_name)
  // Format company_id: comp-pnm-0001
  const idParts = normalize(detail?.company_id).split('-')

  return (
    COMPANY_LOGOS.find((logo) => normalize(logo.code) === code) ??
    COMPANY_LOGOS.find((logo) => idParts.includes(normalize(logo.code))) ??
    COMPANY_LOGOS.find((logo) => name.includes(logo.name)) ??
    DEFAULT_LOGO
  )
}

export function getCompanyPrintLogo(detail) {
  const { src, height } = findCompanyLogo(detail)

  try {
    return { url: new URL(src, window.location.origin).toString(), height }
  } catch {
    return { url: src, height }
  }
}
