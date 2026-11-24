import path from 'node:path'
import sharp from 'sharp'
import mammoth from 'mammoth'
import { PDFParse } from 'pdf-parse'
import { createWorker, OEM } from 'tesseract.js'

export async function extractMemo(buffer: Buffer, type: string) {
  let worker: Awaited<ReturnType<typeof createWorker>> | undefined
  const recognize = async (image: Buffer) => {
    worker ??= await createWorker('eng', OEM.LSTM_ONLY, {
      langPath: path.join(/* turbopackIgnore: true */ process.cwd(), 'node_modules', '@tesseract.js-data', 'eng', '4.0.0_best_int'),
      cacheMethod: 'none',
    })
    const input = await sharp(image).rotate().resize({ width: 2200, height: 2800, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: 'white' }).png().toBuffer()
    return (await worker.recognize(input)).data.text.trim()
  }
  const pagesWithoutText: number[] = []
  let text = ''
  try {
    if (type === 'pdf') {
      const parser = new PDFParse({ data: buffer })
      try {
        const { pages } = await parser.getText()
        const parts: string[] = []
        for (const page of pages) {
          let pageText = page.text.trim()
          if (!pageText) {
            const shot = await parser.getScreenshot({ partial: [page.num], desiredWidth: 1600, imageDataUrl: false })
            pageText = await recognize(Buffer.from(shot.pages[0].data))
          }
          if (!pageText) pagesWithoutText.push(page.num)
          parts.push(pageText)
        }
        text = parts.join('\n\n').trim()
      } finally { await parser.destroy() }
    } else if (type === 'docx') {
      text = (await mammoth.extractRawText({ buffer })).value.trim()
    } else if (type === 'txt') {
      text = buffer.toString('utf8').trim()
    } else {
      text = await recognize(buffer)
    }
    const warning = !text ? 'No readable text found. Enter the memo text manually.'
      : pagesWithoutText.length ? 'Check pages with no readable text: ' + pagesWithoutText.join(', ') : null
    return { text: text || null, warning }
  } finally { await worker?.terminate() }
}
