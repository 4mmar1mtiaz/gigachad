import { NextRequest, NextResponse } from 'next/server'
import { extractWithClaude } from '@/lib/claude'
import { supabaseAdmin } from '@/lib/supabase'
import type { CompanyInfo, ScrapeWebsiteRequest } from '@/types'

const SYSTEM_PROMPT = `You are an expert at extracting structured company information from website content.

Given markdown content scraped from a company website, extract the following and return ONLY valid JSON:

{
  "name": "company name",
  "website": "website URL",
  "description": "1-2 sentence company description",
  "services": ["service 1", "service 2", ...],
  "team_bios": ["Bio of person 1", "Bio of person 2", ...],
  "tone": "professional/casual/technical/formal — describe the writing tone",
  "key_differentiators": ["differentiator 1", "differentiator 2", ...]
}

Extract as much detail as possible. If a field is not found, use an empty string or empty array.`

export async function POST(req: NextRequest) {
  try {
    const body: ScrapeWebsiteRequest = await req.json()
    const { url, project_id } = body

    if (!url) {
      return NextResponse.json({ error: 'url is required' }, { status: 400 })
    }

    // ── 1. Scrape via Firecrawl ──────────────────────────────────────────────
    const firecrawlRes = await fetch('https://api.firecrawl.dev/v1/scrape', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.FIRECRAWL_API_KEY}`,
      },
      body: JSON.stringify({
        url,
        formats: ['markdown'],
        onlyMainContent: true,
      }),
    })

    if (!firecrawlRes.ok) {
      const err = await firecrawlRes.text()
      return NextResponse.json(
        { error: `Firecrawl error: ${err}` },
        { status: 502 }
      )
    }

    const firecrawlData = await firecrawlRes.json()
    const markdown: string = firecrawlData?.data?.markdown ?? firecrawlData?.markdown ?? ''

    if (!markdown) {
      return NextResponse.json(
        { error: 'Firecrawl returned no content for this URL' },
        { status: 422 }
      )
    }

    // ── 2. Extract structured info via Claude ────────────────────────────────
    const company_info = await extractWithClaude<CompanyInfo>(
      SYSTEM_PROMPT,
      `Website URL: ${url}\n\n---\n\n${markdown.slice(0, 15000)}`
    )

    // ── 3. Optionally persist to Supabase ────────────────────────────────────
    if (project_id) {
      await supabaseAdmin
        .from('extracted_data')
        .upsert({ project_id, company_info }, { onConflict: 'project_id' })
    }

    return NextResponse.json({ company_info })
  } catch (err) {
    console.error('[scrape-website]', err)
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Internal server error' },
      { status: 500 }
    )
  }
}
