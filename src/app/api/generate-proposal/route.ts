import { NextRequest } from 'next/server'
import { anthropic, CLAUDE_MODEL } from '@/lib/claude'
import { supabaseAdmin } from '@/lib/supabase'
import type { GenerateProposalRequest } from '@/types'

function buildProposalPrompt(req: GenerateProposalRequest): string {
  const { company_info, capability_data, rfp_data, pricing_input } = req

  return `You are an expert government proposal writer with 20+ years of experience winning federal contracts.

Write a complete, winning proposal in response to the RFP below. Use the company information, capability statement data, and pricing to craft a compelling, compliant proposal.

---

## RFP DETAILS
**Agency:** ${rfp_data.agency}
**Solicitation:** ${rfp_data.solicitation_number}
**Title:** ${rfp_data.title}
**NAICS:** ${rfp_data.naics_code}
**Set-Aside:** ${rfp_data.set_aside}
**Period of Performance:** ${rfp_data.period_of_performance}
**Deadline:** ${rfp_data.deadline}

**Scope of Work:**
${rfp_data.scope}

**Evaluation Criteria:**
${rfp_data.eval_criteria.map((c) => `- ${c.factor} (${c.weight}): ${c.description}`).join('\n')}

**Required Sections:** ${rfp_data.required_sections.join(', ')}
**Page Limits:** ${JSON.stringify(rfp_data.page_limits, null, 2)}

---

## COMPANY PROFILE
**Company:** ${company_info.name}
**Website:** ${company_info.website}
**Description:** ${company_info.description}
**Services:** ${company_info.services.join(', ')}
**Key Differentiators:** ${company_info.key_differentiators.join(', ')}
**Tone:** ${company_info.tone}

**Team:**
${company_info.team_bios.join('\n')}

---

## CAPABILITY STATEMENT
**CAGE Code:** ${capability_data.cage_code}
**UEI:** ${capability_data.uei}
**NAICS Codes:** ${capability_data.naics_codes.join(', ')}
**Certifications:** ${capability_data.certifications.join(', ')}
**Contract Vehicles:** ${capability_data.contract_vehicles.join(', ')}

**Core Competencies:**
${capability_data.core_competencies.map((c) => `- ${c}`).join('\n')}

**Relevant Past Performance:**
${capability_data.past_performance
  .map(
    (p) =>
      `- ${p.agency} | ${p.contract_number} | ${p.value} | ${p.period}\n  ${p.description}`
  )
  .join('\n')}

---

## PRICING
**Total Price:** ${pricing_input.total_price}
${pricing_input.hourly_rates ? `**Hourly Rates:** ${JSON.stringify(pricing_input.hourly_rates)}` : ''}
${pricing_input.labor_categories ? `**Labor Categories:**\n${pricing_input.labor_categories.map((l) => `- ${l.title}: ${l.hours} hrs @ $${l.rate}/hr`).join('\n')}` : ''}
${pricing_input.other_direct_costs ? `**ODCs:** ${pricing_input.other_direct_costs}` : ''}
${pricing_input.notes ? `**Pricing Notes:** ${pricing_input.notes}` : ''}

---

## INSTRUCTIONS

Write the full proposal with the following sections (use ## for section headers):

## Executive Summary
## Technical Approach
## Management Approach
## Past Performance
## Price/Cost Volume

Guidelines:
- Write in the company's voice (tone: ${company_info.tone})
- Directly address each evaluation criterion
- Use specific examples from past performance
- Demonstrate clear understanding of the scope
- Be persuasive, specific, and compliant
- Do not use placeholder text — write the real proposal
- Format with proper headers, bullet points, and structure
- Each section should be substantive and complete`
}

export async function POST(req: NextRequest) {
  const body: GenerateProposalRequest = await req.json()

  const { project_id } = body

  if (!project_id || !body.rfp_data || !body.company_info) {
    return new Response(
      JSON.stringify({ error: 'project_id, rfp_data, and company_info are required' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    )
  }

  const prompt = buildProposalPrompt(body)

  // ── Streaming SSE response ─────────────────────────────────────────────────
  const encoder = new TextEncoder()
  let fullContent = ''

  const stream = new ReadableStream({
    async start(controller) {
      try {
        const anthropicStream = await anthropic.messages.stream({
          model: CLAUDE_MODEL,
          max_tokens: 8192,
          messages: [{ role: 'user', content: prompt }],
        })

        for await (const event of anthropicStream) {
          if (
            event.type === 'content_block_delta' &&
            event.delta.type === 'text_delta'
          ) {
            const chunk = event.delta.text
            fullContent += chunk
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ chunk })}\n\n`)
            )
          }
        }

        // ── Parse sections from the completed proposal ───────────────────────
        const sections = parseSections(fullContent)

        // ── Save to Supabase ─────────────────────────────────────────────────
        await supabaseAdmin.from('proposals').upsert(
          {
            project_id,
            content: fullContent,
            sections,
            edit_history: [],
          },
          { onConflict: 'project_id' }
        )

        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ done: true, sections })}\n\n`)
        )
        controller.close()
      } catch (err) {
        console.error('[generate-proposal]', err)
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({ error: err instanceof Error ? err.message : 'Stream error' })}\n\n`
          )
        )
        controller.close()
      }
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  })
}

function parseSections(content: string): Record<string, string> {
  const sectionRegex = /^## (.+)$/gm
  const sections: Record<string, string> = {}
  const matches = [...content.matchAll(sectionRegex)]

  matches.forEach((match, i) => {
    const title = match[1].trim()
    const start = match.index! + match[0].length
    const end = matches[i + 1]?.index ?? content.length
    const key = title.toLowerCase().replace(/[^a-z0-9]+/g, '_')
    sections[key] = content.slice(start, end).trim()
  })

  return sections
}
