import { useRef, useState } from 'react'

// Input tanggal yang selalu tampil dd/mm/yyyy (input type="date" bawaan mengikuti locale browser).
// Nilai yang keluar/masuk tetap format API: YYYY-MM-DD ('' jika belum lengkap/tidak valid).

const ISO_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/

export function isoToDmy(value) {
  const match = ISO_PATTERN.exec(String(value ?? ''))

  return match ? `${match[3]}/${match[2]}/${match[1]}` : ''
}

export function dmyToIso(text) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(text ?? ''))

  if (!match) {
    return ''
  }

  const [, day, month, year] = match
  const date = new Date(Number(year), Number(month) - 1, Number(day))
  const isValid =
    date.getFullYear() === Number(year) &&
    date.getMonth() === Number(month) - 1 &&
    date.getDate() === Number(day)

  return isValid ? `${year}-${month}-${day}` : ''
}

/** Ketik angka saja; garis miring ditambahkan otomatis: 02042027 -> 02/04/2027. */
function formatTyping(rawText) {
  const digits = String(rawText ?? '').replace(/\D/g, '').slice(0, 8)

  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean).join('/')
}

/**
 * State bersama untuk field dd/mm/yyyy. `value` = YYYY-MM-DD, `onChange(iso)`.
 * Mengembalikan props untuk input teks dan untuk input date tersembunyi (pemilih kalender).
 */
export function useDmyDateInput(value, onChange) {
  const pickerRef = useRef(null)
  const [text, setText] = useState(() => isoToDmy(value))
  const [syncedValue, setSyncedValue] = useState(value)

  // Nilai diubah dari luar (draf, duplikat, reset form): tampilkan ulang teksnya.
  if (value !== syncedValue) {
    setSyncedValue(value)

    if ((value || '') !== dmyToIso(text)) {
      setText(isoToDmy(value))
    }
  }

  const emit = (nextIso) => {
    setSyncedValue(nextIso)

    if (nextIso !== (value || '')) {
      onChange?.(nextIso)
    }
  }

  const handleTextChange = (event) => {
    const nextText = formatTyping(event.target.value)

    const nextIso = dmyToIso(nextText)

    setText(nextText)

    // Nilai form hanya berubah saat tanggal lengkap & valid, atau saat field dikosongkan.
    if (nextIso || !nextText) {
      emit(nextIso)
    }
  }

  const handleBlur = () => {
    // Teks tidak lengkap/tidak valid dikembalikan ke nilai terakhir yang valid.
    if (!dmyToIso(text) && text) {
      setText(isoToDmy(value))
    }
  }

  const handlePickerChange = (event) => {
    const nextIso = event.target.value || ''

    setText(isoToDmy(nextIso))
    emit(nextIso)
  }

  const openPicker = () => {
    const picker = pickerRef.current

    if (!picker) {
      return
    }

    try {
      picker.showPicker()
    } catch {
      picker.focus()
      picker.click()
    }
  }

  return {
    text,
    handleTextChange,
    handleBlur,
    openPicker,
    pickerProps: {
      ref: pickerRef,
      type: 'date',
      tabIndex: -1,
      'aria-hidden': true,
      value: value || '',
      onChange: handlePickerChange,
      style: {
        position: 'absolute',
        right: 0,
        bottom: 0,
        width: 1,
        height: 1,
        opacity: 0,
        border: 0,
        padding: 0,
        pointerEvents: 'none',
      },
    },
  }
}
