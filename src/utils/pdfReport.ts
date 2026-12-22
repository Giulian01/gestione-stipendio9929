import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Report } from './report';

const MARGIN = 14;
const EMERALD: [number, number, number] = [5, 150, 105];

/** I caratteri standard dei PDF non hanno tutti gli spazi e i segni usati dal formato italiano. */
const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, ' ').replace(/\u2212/g, '-');

/** Crea il PDF. Importare questo modulo solo quando serve: contiene l'intera libreria. */
export function createReportPdf(report: Report, createdOn: string): Blob {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();

  doc.setFont('helvetica', 'bold').setFontSize(18);
  doc.text(report.title, MARGIN, 20);
  doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(100);
  doc.text(`Gestione Stipendio · creato il ${createdOn}`, MARGIN, 26);

  const cell = (width - MARGIN * 2) / 3;
  report.summary.forEach(([label, value], i) => {
    const x = MARGIN + (i % 3) * cell;
    const y = 37 + Math.floor(i / 3) * 14;
    doc.setFont('helvetica', 'normal').setFontSize(9).setTextColor(100).text(label, x, y);
    doc.setFont('helvetica', 'bold').setFontSize(13).setTextColor(20).text(plain(value), x, y + 6);
  });

  let y = 37 + Math.ceil(report.summary.length / 3) * 14 + 6;
  for (const table of report.tables) {
    // Il titolo resta con almeno le prime righe della sua tabella
    if (y > height - 45) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold').setFontSize(12).setTextColor(20).text(table.title, MARGIN, y);
    const right = (row: string[]) =>
      row.map((text, i) => ({
        content: plain(text),
        styles: { halign: table.numeric.includes(i) ? ('right' as const) : ('left' as const) },
      }));
    autoTable(doc, {
      startY: y + 3,
      margin: { left: MARGIN, right: MARGIN, bottom: 16 },
      head: [right(table.head)],
      body: table.body.map(right),
      foot: table.foot && [right(table.foot)],
      showFoot: 'lastPage',
      theme: 'striped',
      styles: { fontSize: 9, cellPadding: 1.8 },
      headStyles: { fillColor: EMERALD },
      footStyles: { fillColor: [241, 245, 249], textColor: 20 },
      didDrawPage: ({ cursor }) => {
        if (cursor) y = cursor.y;
      },
    });
    y += 12;
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page).setFont('helvetica', 'normal').setFontSize(8).setTextColor(120);
    doc.text(`Pagina ${page} di ${pages}`, width - MARGIN, height - 8, { align: 'right' });
  }
  return doc.output('blob');
}
