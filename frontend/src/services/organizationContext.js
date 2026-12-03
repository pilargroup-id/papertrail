import api from './api.js'

// Pasangan company/department aktif (switcher header & form RP).
// Department di auth/me tidak membawa company_id, jadi relasinya diambil dari direktori
// department PilarGroup. Tujuannya mencegah kombinasi tidak valid, misalnya
// company PNM + department Kato (Kato milik company KPI).

let departmentCompanyMapPromise = null

function getRows(response) {
  if (Array.isArray(response)) return response
  if (Array.isArray(response?.data)) return response.data
  if (Array.isArray(response?.data?.data)) return response.data.data
  return []
}

/**
 * Map id department -> company_id dari direktori (di-cache per halaman).
 * Jika gagal dimuat, kembalikan Map kosong: pilihan tidak difilter, backend tetap memvalidasi.
 */
export function loadDepartmentCompanyMap() {
  if (!departmentCompanyMapPromise) {
    departmentCompanyMapPromise = api.directory.departments
      .list()
      .then((response) => {
        const map = new Map()

        getRows(response).forEach((department) => {
          const id = department?.id ?? department?.department_id
          const companyId = department?.company_id ?? department?.business_unit_id

          if (id !== undefined && id !== null && companyId) {
            map.set(String(id), String(companyId))
          }
        })

        return map
      })
      .catch(() => {
        departmentCompanyMapPromise = null
        return new Map()
      })
  }

  return departmentCompanyMapPromise
}

export function getOrganizationDepartmentId(department) {
  return String(department?.class_department_id ?? department?.id ?? department?.department_id ?? '')
}

function getDepartmentCompanyId(department, departmentCompanyMap) {
  const directCompanyId = department?.company_id ?? department?.business_unit_id

  if (directCompanyId) {
    return String(directCompanyId)
  }

  const candidateIds = [department?.class_department_id, department?.id, department?.department_id]

  for (const candidateId of candidateIds) {
    if (candidateId !== undefined && candidateId !== null) {
      const companyId = departmentCompanyMap?.get(String(candidateId))

      if (companyId) {
        return companyId
      }
    }
  }

  return ''
}

function getDepartmentLabel(department) {
  const name = department.department_name || department.name
  const className = department.class_name || department.name

  return name && className && name !== className ? `${name} / ${className}` : name || className
}

/** Opsi department milik user: { id, label, companyId, isPrimary }. */
export function getDepartmentOptions(user, departmentCompanyMap) {
  const options = new Map()

  ;(user?.departments ?? []).forEach((department) => {
    if (!department) return

    const id = getOrganizationDepartmentId(department)

    if (id && !options.has(id)) {
      options.set(id, {
        id,
        label: getDepartmentLabel(department) || id,
        companyId: getDepartmentCompanyId(department, departmentCompanyMap),
        isPrimary: Number(department.is_primary) === 1,
      })
    }
  })

  return [...options.values()]
}

/** Opsi company milik user: { id, label, code, name, isPrimary }. */
export function getCompanyOptions(user) {
  const options = new Map()

  ;(user?.companies ?? []).forEach((company) => {
    if (!company) return

    const id = String(company.id ?? company.company_id ?? '')

    if (id && !options.has(id)) {
      options.set(id, {
        id,
        label: company.name || company.code || id,
        code: company.code ?? '',
        name: company.name ?? '',
        isPrimary: Number(company.is_primary) === 1,
      })
    }
  })

  return [...options.values()]
}

export function getActiveDepartmentId(user) {
  const activeDepartment = user?.departments?.find(
    (department) =>
      department &&
      String(department.id ?? department.department_id) === String(user.department_id),
  )

  return String(
    user?.class_department_id ??
      (activeDepartment ? getOrganizationDepartmentId(activeDepartment) : user?.department_id) ??
      '',
  )
}

export function getActiveCompanyId(user) {
  return String(user?.company_id ?? '')
}

/** Department tanpa relasi company yang diketahui tetap ditampilkan (fallback). */
export function isDepartmentInCompany(departmentOption, companyId) {
  return Boolean(departmentOption) && (!departmentOption.companyId || !companyId || departmentOption.companyId === companyId)
}

export function getDepartmentOptionsForCompany(departmentOptions, companyId) {
  return departmentOptions.filter((option) => isDepartmentInCompany(option, companyId))
}

/**
 * Company dipilih: department tetap jika masih milik company tsb, selain itu pilih
 * department pertama (utamakan primary) di company tsb.
 */
export function selectCompany(departmentOptions, companyId, currentDepartmentId) {
  const currentDepartment = departmentOptions.find((option) => option.id === currentDepartmentId)

  if (isDepartmentInCompany(currentDepartment, companyId)) {
    return { companyId, departmentId: currentDepartmentId }
  }

  const companyDepartments = getDepartmentOptionsForCompany(departmentOptions, companyId)
  const nextDepartment =
    companyDepartments.find((option) => option.isPrimary) ?? companyDepartments[0] ?? null

  return { companyId, departmentId: nextDepartment?.id ?? '' }
}

/** Department dipilih: company ikut berpindah ke company pemilik department. */
export function selectDepartment(departmentOptions, companyOptions, departmentId, currentCompanyId) {
  const department = departmentOptions.find((option) => option.id === departmentId)
  const departmentCompanyId = department?.companyId

  if (departmentCompanyId && companyOptions.some((option) => option.id === departmentCompanyId)) {
    return { departmentId, companyId: departmentCompanyId }
  }

  return { departmentId, companyId: currentCompanyId }
}

/**
 * Context aktif yang tidak konsisten (department bukan milik company aktif) dikoreksi:
 * company mengikuti department aktif; jika company itu tidak dimiliki user, department
 * diganti ke department pertama milik company aktif. Mengembalikan null jika sudah valid.
 */
export function getConsistentOrganization(user, departmentCompanyMap) {
  const departmentOptions = getDepartmentOptions(user, departmentCompanyMap)
  const companyOptions = getCompanyOptions(user)
  const departmentId = getActiveDepartmentId(user)
  const companyId = getActiveCompanyId(user)
  const activeDepartment = departmentOptions.find((option) => option.id === departmentId)

  if (!activeDepartment || !companyId || isDepartmentInCompany(activeDepartment, companyId)) {
    return null
  }

  const byDepartment = selectDepartment(departmentOptions, companyOptions, departmentId, companyId)

  if (byDepartment.companyId !== companyId) {
    return byDepartment
  }

  const byCompany = selectCompany(departmentOptions, companyId, departmentId)

  return byCompany.departmentId && byCompany.departmentId !== departmentId ? byCompany : null
}

// Opsi Company/Divisi dari auth/me — sama dengan switcher di header. Divisi difilter per
// company (relasi dari direktori) agar tidak ada kombinasi seperti company PNM + divisi Kato.
export function createRequesterOrganization(user = {}, requesterInfo = {}, departmentCompanyMap) {
  const departmentValue = getActiveDepartmentId(user)
  const companyValue = getActiveCompanyId(user) || String(requesterInfo.company_id ?? '')
  let allDepartmentOptions = getDepartmentOptions(user, departmentCompanyMap)
  let companyOptions = getCompanyOptions(user)

  // Pastikan context aktif selalu tampil walau tidak ada di daftar departments/companies.
  if (departmentValue && !allDepartmentOptions.some((option) => option.id === departmentValue)) {
    allDepartmentOptions = [
      {
        id: departmentValue,
        label: requesterInfo.division || `Divisi #${departmentValue}`,
        companyId: '',
        isPrimary: false,
      },
      ...allDepartmentOptions,
    ]
  }

  if (companyValue && !companyOptions.some((option) => option.id === companyValue)) {
    companyOptions = [
      {
        id: companyValue,
        label: requesterInfo.company || `Company #${companyValue}`,
        code: '',
        name: '',
        isPrimary: false,
      },
      ...companyOptions,
    ]
  }

  const activeDepartment = user.departments?.find(
    (department) => getOrganizationDepartmentId(department) === departmentValue,
  )
  const className = user.class_name || activeDepartment?.class_name || activeDepartment?.name
  const classCode = user.class_code || activeDepartment?.class_code || activeDepartment?.code

  return {
    allDepartmentOptions,
    rawCompanyOptions: companyOptions,
    departmentOptions: getDepartmentOptionsForCompany(allDepartmentOptions, companyValue).map(
      (option) => ({ value: option.id, label: option.label }),
    ),
    departmentValue,
    companyOptions: companyOptions.map((option) => ({
      value: option.id,
      label: [option.code, option.name].filter(Boolean).join(' - ') || option.label,
    })),
    companyValue,
    classLabel: [classCode, className].filter(Boolean).join(' - ') || requesterInfo.division || '',
  }
}

export const initialRequesterOrganization = {
  allDepartmentOptions: [],
  rawCompanyOptions: [],
  departmentOptions: [],
  departmentValue: '',
  companyOptions: [],
  companyValue: '',
  classLabel: '',
}
