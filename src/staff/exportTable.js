// Descarga una tabla como Excel o PDF. Las librerías se cargan solo al usarlas.
const safeName = (titulo) =>
  (titulo || 'tabla').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_').slice(0, 50) || 'tabla'

function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

// "25" o "40,50" pasan a número para que Excel pueda sumarlos; "007" se queda como texto
const toCell = (v) => (/^-?(0|[1-9]\d*)([.,]\d+)?$/.test(String(v).trim()) ? Number(String(v).trim().replace(',', '.')) : v)

export async function downloadExcel({ titulo, columnas, filas }) {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet((titulo || 'Datos').replace(/[\\/?*[\]:]/g, ' ').slice(0, 31))
  ws.addRow(columnas).font = { bold: true }
  filas.forEach((f) => ws.addRow(f.map(toCell)))
  ws.columns.forEach((col, i) => {
    const longest = Math.max(String(columnas[i] ?? '').length, ...filas.map((f) => String(f[i] ?? '').length))
    col.width = Math.min(50, longest + 3)
  })
  const buffer = await wb.xlsx.writeBuffer()
  saveBlob(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${safeName(titulo)}.xlsx`)
}

export async function downloadPdf({ titulo, columnas, filas }) {
  const { jsPDF } = await import('jspdf')
  const autoTable = (await import('jspdf-autotable')).default
  const doc = new jsPDF({ orientation: columnas.length > 5 ? 'landscape' : 'portrait' })
  doc.setFontSize(14)
  doc.text(titulo || 'Tabla', 14, 16)
  doc.setFontSize(9)
  doc.text(new Date().toLocaleString('es-BO', { timeZone: 'America/La_Paz' }), 14, 22)
  autoTable(doc, { head: [columnas], body: filas, startY: 27, styles: { fontSize: 9 } })
  doc.save(`${safeName(titulo)}.pdf`)
}