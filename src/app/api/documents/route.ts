import { hasStoredMemo, privateUploadDir } from '@/lib/upload-storage'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAuthUser } from '@/lib/auth'
import { writeFile, mkdir } from 'fs/promises'
import { existsSync } from 'fs'
import path from 'path'
import { extractMemo } from '@/lib/memo-extraction'
import sharp from 'sharp'
import { imagesToPdf } from '@/lib/image-pdf.mjs'
import { randomUUID } from 'crypto'

export const runtime = 'nodejs'

// GET all documents (admin)
export async function GET() {
  const user = await getAuthUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!['ADMIN','OFFICE','SUPER_ADMIN'].includes(user.role)) return NextResponse.json({ error: 'Staff access required' }, { status: 403 })
  const documents = await db.document.findMany({
    include: {
      uploadedBy: { select: { id: true, name: true, officeName: true } },
      announcement: { select: { title: true } },
      backup: { select: { documentId: true } },
    },
    orderBy: { createdAt: 'desc' },
  })
  const library = await Promise.all(documents.map(async ({backup, ...document}) => ({
    ...document, available: Boolean(backup) || await hasStoredMemo(document.fileUrl),
  })))
  return NextResponse.json({ documents: library })
}

// POST upload a document (admin only)
export async function POST(req: Request) {
  const user = await getAuthUser()
  if (!user || (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN' && user.role !== 'OFFICE')) {
    return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
  }
  try {
    const formData = await req.formData()
    const files = formData.getAll('file').filter((item): item is File => item instanceof File)
    const file = files[0]
    let extractedText = (formData.get('extractedText') as string)?.trim() || null

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    if (files.length > 20 || files.some(item => item.size > 10 * 1024 * 1024) || files.reduce((sum, item) => sum + item.size, 0) > 50 * 1024 * 1024) {
      return NextResponse.json({ error: 'Choose up to 20 files, at most 10 MB each and 50 MB in total' }, { status: 400 })
    }

    if (files.length > 1) {
      const images: { data: Buffer; width: number; height: number }[] = []
      for (const item of files) {
        const extension = item.name.split('.').pop()?.toLowerCase()
        if (!extension || !['jpg', 'jpeg', 'png', 'webp'].includes(extension)) {
          return NextResponse.json({ error: 'Select only JPEG, PNG or WebP images when uploading multiple files' }, { status: 400 })
        }
        try {
          const input = Buffer.from(await item.arrayBuffer())
          const metadata = await sharp(input).metadata()
          if (metadata.format !== (extension === 'jpg' ? 'jpeg' : extension)) throw new Error('Invalid image')
          const result = await sharp(input).rotate().flatten({ background: '#ffffff' }).toColourspace('srgb').jpeg({ quality: 90 }).toBuffer({ resolveWithObject: true })
          images.push({ data: result.data, width: result.info.width, height: result.info.height })
        } catch {
          return NextResponse.json({ error: `Invalid image: ${item.name}` }, { status: 400 })
        }
      }
      const uploadDir = privateUploadDir()
      await mkdir(uploadDir, { recursive: true })
      const name = `${file.name.replace(/\.[^.]+$/, '')}-memo.pdf`
      const safeName = `${randomUUID()}-memo.pdf`
      const pdf = imagesToPdf(images)
      let extractionWarning: string | null = null
      if (!extractedText) {
        const result = await extractMemo(pdf, 'pdf').catch(() => ({ text: null, warning: 'Could not read these images. Enter the memo text manually.' }))
        extractedText = result.text
        extractionWarning = result.warning
      }
      await writeFile(path.join(/* turbopackIgnore: true */ uploadDir, safeName), pdf)
      const document = await db.document.create({ data: { fileName: name, fileUrl: `/uploads/${safeName}`, fileType: 'pdf', extractedText, uploadedById: user.id } })
      return NextResponse.json({ document, extractionWarning }, { status: 201 })
    }

    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: 'File must be 10 MB or smaller' }, { status: 400 })
    }

    const fileType = file.name.split('.').pop()?.toLowerCase() || 'unknown'
    if (!['pdf', 'docx', 'txt', 'jpg', 'jpeg', 'png', 'webp'].includes(fileType)) {
      return NextResponse.json({ error: 'Choose a PDF, DOCX, TXT, JPEG, PNG or WebP file' }, { status: 400 })
    }
    const buffer = Buffer.from(await file.arrayBuffer())
    if (['jpg', 'jpeg', 'png', 'webp'].includes(fileType)) {
      try {
        const { format } = await sharp(buffer).metadata()
        const expectedFormat = fileType === 'jpg' ? 'jpeg' : fileType
        if (format !== expectedFormat) throw new Error('Image format does not match its extension')
      } catch {
        return NextResponse.json({ error: 'The image is invalid or does not match its file extension' }, { status: 400 })
      }
    }
    let extractionWarning: string | null = null
    if (!extractedText) {
      try {
        const result = await extractMemo(buffer, fileType)
        extractedText = result.text
        extractionWarning = result.warning
      } catch {
        extractionWarning = 'Could not extract text from this file. Paste the content manually or try another file.'
      }
    }

    const uploadDir = privateUploadDir()
    if (!existsSync(uploadDir)) {
      await mkdir(uploadDir, { recursive: true })
    }

    const safeName = `${randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
    const filePath = path.join(/* turbopackIgnore: true */ uploadDir, safeName)
    await writeFile(filePath, buffer)

    const document = await db.document.create({
      data: {
        fileName: file.name,
        fileUrl: `/uploads/${safeName}`,
        fileType,
        extractedText,
        uploadedById: user.id,
      },
    })
    return NextResponse.json({ document, extractionWarning }, { status: 201 })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
