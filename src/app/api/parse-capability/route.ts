import { NextRequest, NextResponse } from 'next/server'
import { extractWithClaude } from '@/lib/claude'
import { supabaseAdmin } from '@/lib/supabase'
import type { CapabilityData } from '@/types'

const SYSTEM_PROMPT = `You are an expert at parsing government contracting capability statements.

Extract all available information and return ONLY valid JSON in this exact shape:

{
  "company_name": "string",
  "naics_codes": ["string", ...],
  "cage_code": "string",
  "uei": "string",
  "certifications": ["8(a)", "WOSB", "HUBZone", "SDVOSB", ...],
  "past_performance": [
    {
      "agency": "string",
      "contract_number": "string",
      "description": "string",
      "value": "string",
      "period": "string"
    }
  ],
  "core_competencies": ["competency 1", ...],
  "contract_vehicles": ["GSA MAS", "SEWP V", ...]
}

Use empty strings or empty arrays for missing fields. Do NOT omit any keys.`

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get('content-type') ?? ''
    let text = ''
    let project_id: string | undefined

    if (contentType.includes('multipart/form-data')) {
      // ── PDF upload ─────────────────────────────────────────────────────────
      const formData = await req.formData()
      project_id = (formData.get('project_id') as string) ?? undefined
      const file = formData.get('file') as File | null

      if (file) {
        const arrayBuffer = await file.arrayBuffer()
        const buffer = Buffer.from(arrayBuffer)

        // Dynamically import pdf-parse (CJS module)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const pdfParse = ((await import('pdf-parse')) as any).default ?? (await import('pdf-parse'))
        const parsed = await pdfParse(buffer)
        text = parsed.text
      } else {
        text = (formData.get('text') as string) ?? ''
      }
    } else {
      // ── JSON body with pasted text ─────────────────────────────────────────
      const body = await req.json()
      text = body.text ?? ''
      project_id = body.project_id
    }

    if (!text.trim()) {
      return NextResponse.json(
        { error: 'No text provided. Send a PDF file or paste text.' },
        { status: 400 }
      )
    }

    // ── Extract via Claude ───────────────────────────────────────────────────
    const capability_data = await extractWithClaude<CapabilityData>(
      SYSTEM_PROMPT,
      text.slice(0, 12000)
    )

    // ── Persist to Supabase ──────────────────────────────────────────────────
    if (project_id) {
      await supabaseAdmin
        .from('extracted_data')
        .upsert({ project_id, capability_data }, { onConflict: 'project_id' })
    }

    return NextResponse.json({ capability_data })
  } catch (err) {
    console.error('[parse-capability]', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Internal server error' },
      { status: 500 }
    )
  }
}
