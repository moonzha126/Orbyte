/**
 * Pure client-side exporters for Cosmic Orbit SVG infographics.
 * Exports high-resolution PNG (2x) and standards-compliant single-page PDF without external dependencies.
 */

function sanitizeDownloadFilename(name: string, ext: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return `${cleaned || 'orbyte-infographic'}.${ext}`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

async function svgElementToCanvas(
  svgElement: SVGSVGElement,
  scale = 2,
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  const vb = svgElement.viewBox?.baseVal;
  const width = vb && vb.width > 0 ? vb.width : Number(svgElement.getAttribute('width')) || 1200;
  const height = vb && vb.height > 0 ? vb.height : Number(svgElement.getAttribute('height')) || 720;

  const clone = svgElement.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(clone);
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = new Image();
    img.decoding = 'sync';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Could not rasterize infographic SVG.'));
      img.src = svgUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is unavailable.');

    ctx.fillStyle = '#0B1020';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return { canvas, width: canvas.width, height: canvas.height };
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

export async function exportInfographicAsPng(svgElement: SVGSVGElement, title: string): Promise<void> {
  const { canvas } = await svgElementToCanvas(svgElement, 2);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Failed to encode PNG infographic.');
  triggerBlobDownload(blob, sanitizeDownloadFilename(title, 'png'));
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Generates a valid single-page PDF embedding the rasterized high-res JPEG infographic.
 * Landscape A4-proportioned page matching the diagram aspect ratio.
 */
export async function exportInfographicAsPdf(svgElement: SVGSVGElement, title: string): Promise<void> {
  const { canvas, width: imgW, height: imgH } = await svgElementToCanvas(svgElement, 2);
  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.94);
  const jpegBase64 = jpegDataUrl.split(',')[1] || '';
  const jpegBytes = base64ToUint8(jpegBase64);

  // Page size in PDF points (landscape ~842pt wide scaled proportionally)
  const pageW = 842;
  const pageH = Math.max(420, Math.round((imgH / imgW) * pageW));

  const encoder = new TextEncoder();
  const str = (s: string) => encoder.encode(s);

  const offsets: number[] = [];
  const parts: Uint8Array[] = [];
  let cursor = 0;

  const push = (bytes: Uint8Array) => {
    parts.push(bytes);
    cursor += bytes.length;
  };

  push(str('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n'));

  // 1: Catalog
  offsets.push(cursor);
  push(str('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n'));

  // 2: Pages
  offsets.push(cursor);
  push(str('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n'));

  // 3: Page
  offsets.push(cursor);
  push(
    str(
      `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
    ),
  );

  // 4: Image XObject (DCTDecode JPEG)
  offsets.push(cursor);
  push(
    str(
      `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`,
    ),
  );
  push(jpegBytes);
  push(str('\nendstream\nendobj\n'));

  // 5: Content stream
  const content = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
  const contentBytes = str(content);
  offsets.push(cursor);
  push(str(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`));
  push(contentBytes);
  push(str('endstream\nendobj\n'));

  // XRef table
  const xrefStart = cursor;
  let xref = `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    xref += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  push(str(xref));

  const pdfBytes = concatBytes(parts);
  const pdfCopy = new Uint8Array(pdfBytes.byteLength);
  pdfCopy.set(pdfBytes);
  const blob = new Blob([pdfCopy], { type: 'application/pdf' });
  triggerBlobDownload(blob, sanitizeDownloadFilename(title, 'pdf'));
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
