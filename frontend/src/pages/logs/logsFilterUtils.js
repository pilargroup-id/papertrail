export function toValueOptions(values = [], formatLabel = String) {
  return values.map((value) => ({ value: String(value), label: formatLabel(value) }))
}

export function toIdOptions(items = []) {
  return items.map((item) => ({ value: String(item.id), label: item.name || `#${item.id}` }))
}
