// ─── Company / Website Scrape ────────────────────────────────────────────────

export interface CompanyInfo {
  name: string
  website: string
  description: string
  services: string[]
  team_bios: string[]
  tone: string
  key_differentiators: string[]
}

// ─── Capability Statement ─────────────────────────────────────────────────────

export interface CapabilityData {
  company_name: string
  naics_codes: string[]
  cage_code: string
  uei: string
  certifications: string[]
  past_performance: PastPerformance[]
  core_competencies: string[]
  contract_vehicles: string[]
}

export interface PastPerformance {
  agency: string
  contract_number: string
  description: string
  value: string
  period: string
}

// ─── RFP ─────────────────────────────────────────────────────────────────────

export interface RfpData {
  title: string
  agency: string
  solicitation_number: string
  scope: string
  eval_criteria: EvalCriteria[]
  required_sections: string[]
  page_limits: Record<string, string>
  deadline: string
  set_aside: string
  naics_code: string
  period_of_performance: string
}

export interface EvalCriteria {
  factor: string
  weight: string
  description: string
}

// ─── Pricing ─────────────────────────────────────────────────────────────────

export interface PricingInput {
  total_price: string
  hourly_rates?: Record<string, string>
  labor_categories?: LaborCategory[]
  other_direct_costs?: string
  notes?: string
}

export interface LaborCategory {
  title: string
  hours: number
  rate: number
}

// ─── Proposal ────────────────────────────────────────────────────────────────

export interface ProposalSections {
  executive_summary: string
  technical_approach: string
  management_approach: string
  past_performance: string
  price_volume: string
  [key: string]: string
}

// ─── Supabase DB rows ─────────────────────────────────────────────────────────

export interface Project {
  id: string
  name: string
  created_at: string
  updated_at: string
}

export interface ProjectInput {
  id: string
  project_id: string
  website_url: string | null
  capability_text: string | null
  rfp_text: string | null
  pricing_input: PricingInput | null
  created_at: string
}

export interface ExtractedData {
  id: string
  project_id: string
  company_info: CompanyInfo | null
  capability_data: CapabilityData | null
  rfp_data: RfpData | null
  created_at: string
}

export interface Proposal {
  id: string
  project_id: string
  content: string
  sections: ProposalSections | null
  edit_history: ProposalEdit[]
  created_at: string
  updated_at: string
}

export interface ProposalEdit {
  timestamp: string
  content: string
}

// ─── API request/response shapes ─────────────────────────────────────────────

export interface ScrapeWebsiteRequest {
  url: string
  project_id?: string
}

export interface ScrapeWebsiteResponse {
  company_info: CompanyInfo
}

export interface ParseCapabilityResponse {
  capability_data: CapabilityData
}

export interface ParseRfpRequest {
  text: string
  project_id?: string
}

export interface ParseRfpResponse {
  rfp_data: RfpData
}

export interface GenerateProposalRequest {
  project_id: string
  company_info: CompanyInfo
  capability_data: CapabilityData
  rfp_data: RfpData
  pricing_input: PricingInput
}

export interface ExportRequest {
  proposal_id?: string
  content?: string
  sections?: ProposalSections
  title?: string
}
