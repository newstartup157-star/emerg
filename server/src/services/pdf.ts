export interface InvoiceData {
  orderNumber: string;
  createdAt: string;
  storeName: string;
  storeAddress: string;
  storePhone: string;
  customerName: string;
  customerPhone: string;
  fulfillmentType: string;
  deliveryAddress: string | null;
  paymentMethod: string | null;
  paymentStatus: string;
  items: Array<{
    name: string;
    qty: number;
    unit: string;
    unitPrice: number;
    lineTotal: number;
    status: string;
  }>;
  subtotal: number;
  taxAmount: number;
  deliveryFee: number;
  finalTotal: number;
  previousUdhaar?: number;
  totalWithUdhaar?: number;
}

export interface SupplierReceiptPdfData {
  receiptNumber: string;
  createdAt: string;
  storeName: string;
  storeAddress: string;
  storePhone: string;
  supplierName: string;
  supplierCode: string;
  supplierPhone: string;
  items: Array<{
    name: string;
    qty: number;
    unit: string;
    rate: number;
    line_total: number;
  }>;
  supplyAmount: number;
  previousUdhaar: number;
  totalDue: number;
  paidAmount: number;
  newBalance: number;
  paymentMethod: string;
  notes: string | null;
}

function escapePdfText(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

/**
 * Generates a valid single-page PDF 1.4 invoice buffer with zero external native dependencies.
 */
export function generateInvoicePdf(invoice: InvoiceData): Buffer {
  const lines: string[] = [];
  let y = 780;

  const drawText = (text: string, x: number, yPos: number, size = 10, bold = false) => {
    const font = bold ? '/F2' : '/F1';
    lines.push(`BT ${font} ${size} Tf 1 0 0 1 ${x} ${yPos} Tm (${escapePdfText(text)}) Tj ET`);
  };

  const drawLine = (yPos: number) => {
    lines.push(`0.75 w 40 ${yPos} m 555 ${yPos} l S`);
  };

  drawText('VOICE KIRANA - TAX INVOICE', 40, y, 16, true);
  drawText(`Invoice #: ${invoice.orderNumber}`, 380, y, 11, true);
  y -= 18;
  drawText(`Date: ${invoice.createdAt.slice(0, 19).replace('T', ' ')}`, 380, y, 9, false);
  drawText(invoice.storeName, 40, y, 12, true);
  y -= 14;
  drawText(invoice.storeAddress.slice(0, 62), 40, y, 9, false);
  y -= 13;
  drawText(`Store Ph: ${invoice.storePhone}`, 40, y, 9, false);
  y -= 16;
  drawLine(y);
  y -= 18;

  drawText(`Customer: ${invoice.customerName} (${invoice.customerPhone})`, 40, y, 10, true);
  y -= 14;
  drawText(`Fulfillment: ${invoice.fulfillmentType.toUpperCase()}`, 40, y, 9, false);
  drawText(`Payment: ${(invoice.paymentMethod || 'Pending').toUpperCase()} (${invoice.paymentStatus.toUpperCase()})`, 330, y, 9, false);
  y -= 14;
  if (invoice.deliveryAddress) {
    drawText(`Address: ${invoice.deliveryAddress.slice(0, 75)}`, 40, y, 9, false);
    y -= 14;
  }

  y -= 6;
  drawLine(y);
  y -= 15;
  drawText('Item', 40, y, 10, true);
  drawText('Qty', 280, y, 10, true);
  drawText('Rate (INR)', 360, y, 10, true);
  drawText('Total (INR)', 470, y, 10, true);
  y -= 8;
  drawLine(y);
  y -= 15;

  for (const item of invoice.items.slice(0, 24)) {
    const label = item.status === 'unavailable' ? `${item.name} [UNAVAILABLE]` : item.name;
    drawText(label.slice(0, 38), 40, y, 9, false);
    drawText(`${item.qty} ${item.unit}`, 280, y, 9, false);
    drawText(`Rs ${item.unitPrice.toFixed(2)}`, 360, y, 9, false);
    drawText(`Rs ${item.lineTotal.toFixed(2)}`, 470, y, 9, false);
    y -= 15;
  }

  y -= 5;
  drawLine(y);
  y -= 18;
  drawText('Subtotal:', 360, y, 10, false);
  drawText(`Rs ${invoice.subtotal.toFixed(2)}`, 470, y, 10, false);
  y -= 15;
  drawText('Taxes / GST:', 360, y, 10, false);
  drawText(`Rs ${invoice.taxAmount.toFixed(2)}`, 470, y, 10, false);
  y -= 15;
  drawText('Delivery Fee:', 360, y, 10, false);
  drawText(`Rs ${invoice.deliveryFee.toFixed(2)}`, 470, y, 10, false);
  y -= 8;
  drawLine(y);
  y -= 17;
  drawText('Grand Total:', 360, y, 12, true);
  drawText(`Rs ${invoice.finalTotal.toFixed(2)}`, 470, y, 12, true);

  if (invoice.previousUdhaar && invoice.previousUdhaar > 0) {
    const netPayable = Number((invoice.totalWithUdhaar || invoice.finalTotal + invoice.previousUdhaar).toFixed(2));
    y -= 16;
    drawText('Previous Udhaar Balance:', 320, y, 10, false);
    drawText(`+ Rs ${invoice.previousUdhaar.toFixed(2)}`, 470, y, 10, false);
    y -= 8;
    drawLine(y);
    y -= 17;
    drawText('Net Total (Bill + Udhaar):', 310, y, 12, true);
    drawText(`Rs ${netPayable.toFixed(2)}`, 470, y, 12, true);
    y -= 16;
    drawText(`* Note: Added money includes Rs ${invoice.previousUdhaar.toFixed(2)} of previous Udhaar money.`, 40, y, 9, true);
  }

  y -= 30;
  drawText('Thank you for supporting your neighbourhood Kirana store via General-ly!', 40, Math.max(40, y), 9, false);

  const streamContent = lines.join('\n');
  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf-8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf-8'));
    pdf += obj;
  }
  const xrefStart = Buffer.byteLength(pdf, 'utf-8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf-8');
}

export function generateSupplierReceiptPdf(data: SupplierReceiptPdfData): Buffer {
  const lines: string[] = [];
  let y = 780;

  const drawText = (text: string, x: number, yPos: number, size = 10, bold = false) => {
    const font = bold ? '/F2' : '/F1';
    lines.push(`BT ${font} ${size} Tf 1 0 0 1 ${x} ${yPos} Tm (${escapePdfText(text)}) Tj ET`);
  };

  const drawLine = (yPos: number) => {
    lines.push(`0.75 w 40 ${yPos} m 555 ${yPos} l S`);
  };

  drawText('VOICE KIRANA - SUPPLIER INVOICE & UDHAAR RECEIPT', 40, y, 14, true);
  drawText(`Receipt #: ${data.receiptNumber}`, 380, y, 10, true);
  y -= 18;
  drawText(`Date: ${data.createdAt.slice(0, 19).replace('T', ' ')}`, 380, y, 9, false);
  drawText(`Store: ${data.storeName}`, 40, y, 12, true);
  y -= 14;
  drawText(data.storeAddress.slice(0, 62), 40, y, 9, false);
  y -= 13;
  drawText(`Store Contact: ${data.storePhone}`, 40, y, 9, false);
  y -= 16;
  drawLine(y);
  y -= 18;

  drawText(`Supplier: ${data.supplierName} (Code: ${data.supplierCode})`, 40, y, 11, true);
  drawText(`Supplier Ph: ${data.supplierPhone}`, 360, y, 9, false);
  y -= 14;
  drawText(`Payment Status: ${data.paymentMethod.toUpperCase()}`, 40, y, 9, false);
  y -= 14;
  if (data.notes) {
    drawText(`Notes: ${data.notes.slice(0, 75)}`, 40, y, 9, false);
    y -= 14;
  }

  y -= 6;
  drawLine(y);
  y -= 15;
  drawText('Supplied Item / Description', 40, y, 10, true);
  drawText('Qty', 280, y, 10, true);
  drawText('Rate (INR)', 360, y, 10, true);
  drawText('Total (INR)', 470, y, 10, true);
  y -= 8;
  drawLine(y);
  y -= 15;

  if (data.items.length === 0) {
    drawText('Supplies delivered as per physical challan', 40, y, 9, false);
    drawText(`Rs ${data.supplyAmount.toFixed(2)}`, 470, y, 9, false);
    y -= 16;
  } else {
    for (const item of data.items.slice(0, 18)) {
      drawText(item.name.slice(0, 36), 40, y, 9, false);
      drawText(`${item.qty} ${item.unit}`, 280, y, 9, false);
      drawText(`Rs ${item.rate.toFixed(2)}`, 360, y, 9, false);
      drawText(`Rs ${item.line_total.toFixed(2)}`, 470, y, 9, false);
      y -= 15;
    }
  }

  y -= 5;
  drawLine(y);
  y -= 18;
  drawText('Current Supply Amount:', 340, y, 10, false);
  drawText(`Rs ${data.supplyAmount.toFixed(2)}`, 470, y, 10, false);

  y -= 16;
  drawText('Previous Udhaar Balance:', 340, y, 10, false);
  drawText(`+ Rs ${data.previousUdhaar.toFixed(2)}`, 470, y, 10, false);

  y -= 8;
  drawLine(y);
  y -= 16;
  drawText('Total Due (Supply + Udhaar):', 320, y, 11, true);
  drawText(`Rs ${data.totalDue.toFixed(2)}`, 470, y, 11, true);

  if (data.paidAmount > 0) {
    y -= 15;
    drawText('Amount Paid Now:', 340, y, 10, false);
    drawText(`- Rs ${data.paidAmount.toFixed(2)}`, 470, y, 10, false);
  }

  y -= 15;
  drawText('Remaining Udhaar Balance:', 320, y, 11, true);
  drawText(`Rs ${data.newBalance.toFixed(2)}`, 470, y, 11, true);

  y -= 25;
  drawLine(y);
  y -= 18;
  drawText(`* Note: Added money includes Rs ${data.previousUdhaar.toFixed(2)} of Udhaar money left from previous supplies.`, 40, y, 9, true);
  y -= 25;
  drawText('Authorized Signature: _______________________        Supplier Signature: _______________________', 40, Math.max(40, y), 9, false);

  const streamContent = lines.join('\n');
  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf-8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf-8'));
    pdf += obj;
  }
  const xrefStart = Buffer.byteLength(pdf, 'utf-8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf-8');
}
