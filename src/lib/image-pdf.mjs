// Build a PDF with one JPEG per page. Image buffers are supplied by sharp.
export function imagesToPdf(images) {
  const objects = []
  const pageIds = images.map((_, index) => 3 + index * 3)
  objects[1] = Buffer.from('<< /Type /Catalog /Pages 2 0 R >>')
  objects[2] = Buffer.from(`<< /Type /Pages /Count ${images.length} /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] >>`)
  images.forEach(({ data, width, height }, index) => {
    const pageId = pageIds[index]
    // PDF page dimensions are points; preserve the image aspect ratio.
    const scale = Math.min(1, 14400 / Math.max(width, height))
    const w = +(width * scale).toFixed(2)
    const h = +(height * scale).toFixed(2)
    const commands = Buffer.from(`q\n${w} 0 0 ${h} 0 0 cm\n/Im0 Do\nQ\n`)
    objects[pageId] = Buffer.from(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 ${pageId + 1} 0 R >> >> /Contents ${pageId + 2} 0 R >>`)
    objects[pageId + 1] = Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${data.length} >>\nstream\n`), data, Buffer.from('\nendstream')])
    objects[pageId + 2] = Buffer.concat([Buffer.from(`<< /Length ${commands.length} >>\nstream\n`), commands, Buffer.from('endstream')])
  })
  const parts = [Buffer.from('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n', 'binary')]
  const offsets = [0]
  let length = parts[0].length
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = length
    const part = Buffer.concat([Buffer.from(`${id} 0 obj\n`), objects[id], Buffer.from('\nendobj\n')])
    parts.push(part)
    length += part.length
  }
  const xref = length
  parts.push(Buffer.from(`xref\n0 ${objects.length}\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`))
  return Buffer.concat(parts)
}
