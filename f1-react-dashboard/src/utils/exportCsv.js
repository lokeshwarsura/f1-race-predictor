export function exportToCsv(filename, rows, columns) {
  if (!rows || !rows.length) return
  const cols = columns || Object.keys(rows[0]).map((key) => ({ key, label: key }))
  const escape = (val) => {
    const str = val === null || val === undefined ? '' : String(val)
    if (/[",\n]/.test(str)) return `"${str.replaceAll('"', '""')}"`
    return str
  }
  const header = cols.map((c) => escape(c.label)).join(',')
  const body = rows.map((row) => cols.map((c) => escape(row[c.key])).join(',')).join('\n')
  const blob = new Blob([`${header}\n${body}`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
