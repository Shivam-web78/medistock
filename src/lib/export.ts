import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import * as XLSX from 'xlsx'

export type Cell = string | number

export function makePdf(o: { shop: string; title: string; range?: string; head: string[]; rows: Cell[][]; summary: [string, Cell][] }): jsPDF {
  const doc = new jsPDF({ orientation: o.head.length > 7 ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' })
  const w = doc.internal.pageSize.getWidth()
  doc.setFontSize(16).setFont('helvetica', 'bold').text(o.shop, 40, 44)
  doc.setFontSize(12).text(o.title, 40, 64)
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(90)
  doc.text(`Generated: ${new Date().toLocaleString('en-IN')}${o.range ? `   Period: ${o.range}` : ''}`, 40, 80)
  doc.setTextColor(0)
  let y = 100
  o.summary.forEach(([k, v]) => { doc.text(`${k}: ${v}`, 40, y); y += 13 })
  autoTable(doc, { startY: y + 6, head: [o.head], body: o.rows.map((r) => r.map(String)), styles: { fontSize: 8, cellPadding: 3 }, headStyles: { fillColor: [15, 61, 40] }, margin: { left: 40, right: 40 } })
  const n = doc.getNumberOfPages()
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8).text(`Page ${i} of ${n}`, w - 40, doc.internal.pageSize.getHeight() - 20, { align: 'right' }) }
  return doc
}

export function downloadXlsx(head: string[], rows: Cell[][], filename: string, sheet = 'Sheet1') {
  const ws = XLSX.utils.aoa_to_sheet([head, ...rows]); const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, sheet); XLSX.writeFile(wb, filename)
}
