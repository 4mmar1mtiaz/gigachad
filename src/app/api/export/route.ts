import { NextRequest, NextResponse } from 'next/server'
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  BorderStyle,
  Table,
  TableRow,
  TableCell,
  WidthType,
} from 'docx'
import { supabaseAdmin } from '@/lib/supabase'
import type { ExportRequest, ProposalSections } from '@/types'

export async function POST(req: NextRequest) {
  try {
    const body: ExportRequest = await req.json()
    const { proposal_id, content, sections, title } = body

    let proposalContent = content ?? ''
    let proposalSections = sections
    let proposalTitle = title ?? 'Government Contract Proposal'

    // ── Load from Supabase if proposal_id is provided ────────────────────────
    if (proposal_id && !proposalContent) {
      const { data, error } = await supabaseAdmin
        .from('proposals')
        .select('content, sections')
        .eq('id', proposal_id)
        .single()

      if (error || !data) {
        return NextResponse.json({ error: 'Proposal not found' }, { status: 404 })
      }
      proposalContent = data.content ?? ''
      proposalSections = data.sections as ProposalSections
    }

    if (!proposalContent && !proposalSections) {
      return NextResponse.json(
        { error: 'Provide either proposal_id, content, or sections' },
        { status: 400 }
      )
    }

    // ── Build DOCX ───────────────────────────────────────────────────────────
    const doc = buildDocument(proposalTitle, proposalContent, proposalSections)
    const buffer = await Packer.toBuffer(doc)

    const filename = `${proposalTitle.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.docx`

    return new NextResponse(buffer as unknown as BodyInit, {
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': buffer.length.toString(),
      },
    })
  } catch (err) {
    console.error('[export]', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Internal server error' },
      { status: 500 }
    )
  }
}

function buildDocument(
  title: string,
  content: string,
  sections?: ProposalSections | null
): Document {
  const children: Paragraph[] = []

  // ── Cover title ─────────────────────────────────────────────────────────
  children.push(
    new Paragraph({
      text: title,
      heading: HeadingLevel.TITLE,
      alignment: AlignmentType.CENTER,
      spacing: { after: 400 },
    })
  )

  // ── Parse the markdown-like content into DOCX paragraphs ────────────────
  const lines = content.split('\n')
  let inList = false

  for (const line of lines) {
    const trimmed = line.trim()

    if (!trimmed) {
      inList = false
      children.push(new Paragraph({ text: '', spacing: { after: 100 } }))
      continue
    }

    if (trimmed.startsWith('## ')) {
      inList = false
      children.push(
        new Paragraph({
          text: trimmed.replace(/^## /, ''),
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 400, after: 200 },
          border: {
            bottom: {
              color: '2563EB',
              space: 1,
              style: BorderStyle.SINGLE,
              size: 6,
            },
          },
        })
      )
    } else if (trimmed.startsWith('### ')) {
      inList = false
      children.push(
        new Paragraph({
          text: trimmed.replace(/^### /, ''),
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 300, after: 150 },
        })
      )
    } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      inList = true
      children.push(
        new Paragraph({
          text: trimmed.replace(/^[-*] /, ''),
          bullet: { level: 0 },
          spacing: { after: 80 },
        })
      )
    } else if (/^\d+\. /.test(trimmed)) {
      inList = true
      children.push(
        new Paragraph({
          text: trimmed.replace(/^\d+\. /, ''),
          numbering: { reference: 'default-numbering', level: 0 },
          spacing: { after: 80 },
        })
      )
    } else if (trimmed.startsWith('**') && trimmed.endsWith('**')) {
      // Bold paragraph (label-style)
      inList = false
      children.push(
        new Paragraph({
          children: [
            new TextRun({
              text: trimmed.replace(/\*\*/g, ''),
              bold: true,
            }),
          ],
          spacing: { after: 100 },
        })
      )
    } else {
      inList = false
      // Handle inline bold within normal paragraphs
      const runs = parseInlineFormatting(trimmed)
      children.push(
        new Paragraph({
          children: runs,
          spacing: { after: 120 },
        })
      )
    }
  }

  return new Document({
    numbering: {
      config: [
        {
          reference: 'default-numbering',
          levels: [
            {
              level: 0,
              format: 'decimal',
              text: '%1.',
              alignment: AlignmentType.LEFT,
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1440,   // 1 inch
              right: 1440,
              bottom: 1440,
              left: 1440,
            },
          },
        },
        children,
      },
    ],
    styles: {
      default: {
        document: {
          run: {
            font: 'Calibri',
            size: 24, // 12pt
          },
          paragraph: {
            spacing: { line: 276 }, // 1.15 line spacing
          },
        },
      },
    },
  })
}

function parseInlineFormatting(text: string): TextRun[] {
  const runs: TextRun[] = []
  const parts = text.split(/(\*\*[^*]+\*\*)/)

  for (const part of parts) {
    if (part.startsWith('**') && part.endsWith('**')) {
      runs.push(new TextRun({ text: part.slice(2, -2), bold: true }))
    } else if (part) {
      runs.push(new TextRun({ text: part }))
    }
  }

  return runs.length > 0 ? runs : [new TextRun({ text })]
}
