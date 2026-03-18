import { NextRequest, NextResponse } from 'next/server'
import { extractWithClaude } from '@/lib/claude'
import { supabaseAdmin } from '@/lib/supabase'
import type { ParseRfpRequest, RfpData } from '@/types'

const SYSTEM_PROMPT = `You are an expert at analyzing government RFPs (Requests for Proposals) and solicitations.

Extract all key information and return ONLY valid JSON in this exact shape:

{
  "title": "solicitation title",
  "agency": "issuing agency/office",
  "solicitation_number": "string",
  "scope": "detailed description of the work required",
  "eval_criteria": [
    {
      "factor": "Technical Approach",
      "weight": "40%",
      "description": "what evaluators are looking for"
    }
  ],
  "required_sections": ["Executive Summary", "Technical Approach", ...],
  "page_limits": {
    "Technical Volume": "30 pages",
    "Management Volume": "15 pages"
  },
  "deadline": "ISO date string or descriptive date",
  "set_aside": "Small Business / 8(a) / WOSB / Full and Open / etc.",
  "naics_code": "string",
  "period_of_performance": "string"
}

Use empty strings or empty arrays for missing fields. Do NOT omit any keys.`

export async function POST(req: NextRequest) {
  try {
    const body: ParseRfpRequest = await req.json()
    const { text, project_id } = body

    if (!text?.trim()) {
      return NextResponse.json({ error: 'text is required' }, { status: 400 })
    }

    // ── Extract via Claude ───────────────────────────────────────────────────
    const rfp_data = await extractWithClaude<RfpData>(
      SYSTEM_PROMPT,
      text.slice(0, 15000)
    )

    // ── Persist to Supabase ──────────────────────────────────────────────────
    if (project_id) {
      await supabaseAdmin
        .from('extracted_data')
        .upsert({ project_id, rfp_data }, { onConflict: 'project_id' })
    }

    return NextResponse.json({ rfp_data })
  } catch (err) {
    console.error('[parse-rfp]', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Internal server error' },
      { status: 500 }
    )
  }
}
