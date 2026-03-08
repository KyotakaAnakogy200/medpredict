type PdfOptions = {
  title: string;
  subtitle?: string;
  lines: string[];
  footer?: string;
};

function normalizeText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' ');
}

function escapePdfText(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapText(value: string, maxChars: number) {
  const words = value.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const next = words[i];
    if (`${current} ${next}`.length <= maxChars) current = `${current} ${next}`;
    else {
      lines.push(current);
      current = next;
    }
  }
  lines.push(current);
  return lines;
}

function pushText(commands: string[], text: string, x: number, y: number, size = 10, bold = false) {
  const clean = normalizeText(text);
  if (!clean) return;
  const font = bold ? 'F2' : 'F1';
  commands.push(`BT /${font} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${escapePdfText(clean)}) Tj ET`);
}

function drawLine(commands: string[], x1: number, y1: number, x2: number, y2: number, width = 0.6) {
  commands.push(`${width.toFixed(2)} w`);
  commands.push(`${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
}

function drawRect(commands: string[], x: number, y: number, width: number, height: number, lineWidth = 0.6) {
  commands.push(`${lineWidth.toFixed(2)} w`);
  commands.push(`${x.toFixed(2)} ${y.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re S`);
}

function buildPdf(commands: string[]) {
  const content = `${commands.join('\n')}\n`;
  const objects: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${content.length} >>\nstream\n${content}endstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${offsets[i].toString().padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return pdf;
}

function parseKeyValueRows(lines: string[]) {
  return lines
    .map((raw) => {
      const line = normalizeText(raw);
      const separatorIndex = line.indexOf(':');
      if (separatorIndex < 2) return null;
      const key = line.slice(0, separatorIndex).trim();
      const value = line.slice(separatorIndex + 1).trim();
      if (!key || !value) return null;
      return { key, value };
    })
    .filter((row): row is { key: string; value: string } => Boolean(row));
}

export function createStructuredPdfBlob({ title, subtitle, lines, footer }: PdfOptions) {
  const commands: string[] = [];
  commands.push('0.94 0.97 1 rg');
  commands.push('40 772 515 40 re f');
  commands.push('0 g');
  drawLine(commands, 40, 768, 555, 768, 0.8);

  pushText(commands, title, 50, 794, 17, true);
  if (subtitle) pushText(commands, subtitle, 50, 779, 10, false);
  pushText(commands, `Genere le ${new Date().toLocaleString('fr-FR')}`, 365, 779, 9, false);

  const normalizedLines = lines.map((line) => normalizeText(line)).filter(Boolean);
  const kvRows = parseKeyValueRows(normalizedLines);
  const useTable = kvRows.length >= 4 && kvRows.length >= Math.floor(normalizedLines.length * 0.6);

  let y = 744;

  if (useTable) {
    const tableX = 50;
    const tableWidth = 495;
    const keyWidth = 155;
    const valueWidth = tableWidth - keyWidth;

    commands.push('0.93 0.95 0.98 rg');
    commands.push(`${tableX} ${y - 20} ${tableWidth} 20 re f`);
    commands.push('0 g');
    drawRect(commands, tableX, y - 20, tableWidth, 20, 0.8);
    drawLine(commands, tableX + keyWidth, y, tableX + keyWidth, y - 20, 0.6);
    pushText(commands, 'Champ', tableX + 4, y - 14, 9, true);
    pushText(commands, 'Valeur', tableX + keyWidth + 4, y - 14, 9, true);
    y -= 20;

    let truncated = false;
    for (const row of kvRows) {
      const keyLines = wrapText(row.key, 28);
      const valueLines = wrapText(row.value, 60);
      const maxLines = Math.max(keyLines.length, valueLines.length);
      const rowHeight = Math.max(20, 8 + maxLines * 10);

      if (y - rowHeight < 110) {
        truncated = true;
        break;
      }

      drawRect(commands, tableX, y - rowHeight, tableWidth, rowHeight, 0.6);
      drawLine(commands, tableX + keyWidth, y, tableX + keyWidth, y - rowHeight, 0.5);

      let keyY = y - 12;
      keyLines.forEach((line) => {
        pushText(commands, line, tableX + 4, keyY, 8, false);
        keyY -= 10;
      });

      let valueY = y - 12;
      valueLines.forEach((line) => {
        pushText(commands, line, tableX + keyWidth + 4, valueY, 8, false);
        valueY -= 10;
      });

      y -= rowHeight;
    }

    if (truncated) {
      pushText(commands, '... rapport tronque: reduisez le contenu pour tout afficher ...', 50, y - 12, 9, false);
      y -= 18;
    }
  } else {
    let truncated = false;
    for (const line of normalizedLines) {
      const wrapped = wrapText(line, 92);
      for (const chunk of wrapped) {
        if (y < 92) {
          truncated = true;
          break;
        }
        pushText(commands, chunk, 50, y, 10, false);
        y -= 13;
      }
      if (truncated) break;
      y -= 1;
    }

    if (truncated) {
      pushText(commands, '... document tronque: exportez un rapport plus court pour tout afficher ...', 50, y, 9, false);
    }
  }

  drawLine(commands, 50, 84, 545, 84, 0.8);
  pushText(commands, footer || 'Document MedPredict - confidentiel', 50, 70, 9, false);

  return new Blob([buildPdf(commands)], { type: 'application/pdf' });
}
