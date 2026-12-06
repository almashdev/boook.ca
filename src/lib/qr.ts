import qrcode from 'qrcode-generator';

/** A QR code as one inline SVG path set. Error correction M, one dark square per module, a quiet zone of 4 modules. */
export function qrSvg(text: string, opts: { label: string; size?: number } = { label: 'QR code' }): string {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); const pad = 4; const dim = n + pad * 2;
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + pad} ${y + pad}h1v1h-1z`;
  const size = opts.size ?? 192;
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${opts.label.replace(/[<>&"]/g, '')}" viewBox="0 0 ${dim} ${dim}" width="${size}" height="${size}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="#fff"/><path d="${d}" fill="#0A0A0A"/></svg>`;
}
