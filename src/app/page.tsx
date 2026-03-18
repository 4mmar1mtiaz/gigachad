"use client";

import { useState, useRef } from "react";
import type {
  CompanyInfo,
  CapabilityData,
  RfpData,
  PricingInput,
  ProposalSections,
} from "@/types";

// ─── Step definitions ─────────────────────────────────────────────────────────

type Step = "input" | "parsing" | "review" | "generating" | "export";

interface ParseStatus {
  website: "idle" | "loading" | "done" | "error";
  capability: "idle" | "loading" | "done" | "error";
  rfp: "idle" | "loading" | "done" | "error";
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: ParseStatus[keyof ParseStatus] }) {
  const map = {
    idle: "bg-gray-700 text-gray-400",
    loading: "bg-blue-900 text-blue-300 animate-pulse",
    done: "bg-green-900 text-green-300",
    error: "bg-red-900 text-red-300",
  };
  const label = { idle: "Waiting", loading: "Processing…", done: "Done", error: "Failed" };
  return (
    <span className={`px-2 py-0.5 rounded text-xs font-medium ${map[status]}`}>
      {label[status]}
    </span>
  );
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-gray-800 bg-gray-900 p-5">
      <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-3">
        {title}
      </h3>
      {children}
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <label className="block text-sm font-medium text-gray-300 mb-1">{children}</label>
  );
}

function Input({
  value,
  onChange,
  placeholder,
  type = "text",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
    />
  );
}

function Textarea({
  value,
  onChange,
  placeholder,
  rows = 6,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
}) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      rows={rows}
      className="w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 resize-y"
    />
  );
}

function Btn({
  onClick,
  disabled,
  variant = "primary",
  children,
}: {
  onClick?: () => void;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "success";
  children: React.ReactNode;
}) {
  const base =
    "inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed";
  const styles = {
    primary: "bg-blue-600 hover:bg-blue-500 text-white",
    secondary: "bg-gray-700 hover:bg-gray-600 text-gray-100",
    success: "bg-green-600 hover:bg-green-500 text-white",
  };
  return (
    <button onClick={onClick} disabled={disabled} className={`${base} ${styles[variant]}`}>
      {children}
    </button>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function Home() {
  const [step, setStep] = useState<Step>("input");
  const [projectName, setProjectName] = useState("");
  const [projectId, setProjectId] = useState<string | null>(null);

  // Inputs
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [capabilityText, setCapabilityText] = useState("");
  const [capabilityFile, setCapabilityFile] = useState<File | null>(null);
  const [rfpText, setRfpText] = useState("");
  const [pricing, setPricing] = useState<PricingInput>({
    total_price: "",
    notes: "",
  });

  // Parsed data
  const [companyInfo, setCompanyInfo] = useState<CompanyInfo | null>(null);
  const [capabilityData, setCapabilityData] = useState<CapabilityData | null>(null);
  const [rfpData, setRfpData] = useState<RfpData | null>(null);

  // Status
  const [parseStatus, setParseStatus] = useState<ParseStatus>({
    website: "idle",
    capability: "idle",
    rfp: "idle",
  });
  const [parseErrors, setParseErrors] = useState<Record<string, string>>({});

  // Generation
  const [proposal, setProposal] = useState("");
  const [proposalSections, setProposalSections] = useState<ProposalSections | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);

  // ── Step 2: Run all 3 parsers in parallel ───────────────────────────────────

  async function runParsing() {
    setStep("parsing");
    setParseErrors({});

    const errors: Record<string, string> = {};

    const tasks: Promise<void>[] = [];

    // Website scrape
    if (websiteUrl.trim()) {
      setParseStatus((s) => ({ ...s, website: "loading" }));
      tasks.push(
        fetch("/api/scrape-website", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: websiteUrl, project_id: projectId }),
        })
          .then((r) => r.json())
          .then((d) => {
            if (d.error) throw new Error(d.error);
            setCompanyInfo(d.company_info);
            setParseStatus((s) => ({ ...s, website: "done" }));
          })
          .catch((e) => {
            errors.website = e.message;
            setParseStatus((s) => ({ ...s, website: "error" }));
          })
      );
    }

    // Capability parse
    if (capabilityFile || capabilityText.trim()) {
      setParseStatus((s) => ({ ...s, capability: "loading" }));
      const form = new FormData();
      if (capabilityFile) {
        form.append("file", capabilityFile);
      } else {
        form.append("text", capabilityText);
      }
      if (projectId) form.append("project_id", projectId);

      tasks.push(
        fetch("/api/parse-capability", { method: "POST", body: form })
          .then((r) => r.json())
          .then((d) => {
            if (d.error) throw new Error(d.error);
            setCapabilityData(d.capability_data);
            setParseStatus((s) => ({ ...s, capability: "done" }));
          })
          .catch((e) => {
            errors.capability = e.message;
            setParseStatus((s) => ({ ...s, capability: "error" }));
          })
      );
    }

    // RFP parse
    if (rfpText.trim()) {
      setParseStatus((s) => ({ ...s, rfp: "loading" }));
      tasks.push(
        fetch("/api/parse-rfp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: rfpText, project_id: projectId }),
        })
          .then((r) => r.json())
          .then((d) => {
            if (d.error) throw new Error(d.error);
            setRfpData(d.rfp_data);
            setParseStatus((s) => ({ ...s, rfp: "done" }));
          })
          .catch((e) => {
            errors.rfp = e.message;
            setParseStatus((s) => ({ ...s, rfp: "error" }));
          })
      );
    }

    await Promise.allSettled(tasks);
    setParseErrors(errors);
    setStep("review");
  }

  // ── Step 4: Generate proposal with streaming ────────────────────────────────

  async function generateProposal() {
    if (!companyInfo || !capabilityData || !rfpData || !projectId) return;

    setStep("generating");
    setIsGenerating(true);
    setProposal("");

    const res = await fetch("/api/generate-proposal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        project_id: projectId,
        company_info: companyInfo,
        capability_data: capabilityData,
        rfp_data: rfpData,
        pricing_input: pricing,
      }),
    });

    const reader = res.body?.getReader();
    const decoder = new TextDecoder();

    if (!reader) {
      setIsGenerating(false);
      return;
    }

    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        try {
          const payload = JSON.parse(line.slice(6));
          if (payload.chunk) {
            setProposal((prev) => prev + payload.chunk);
          }
          if (payload.done && payload.sections) {
            setProposalSections(payload.sections);
          }
        } catch {
          // skip malformed SSE lines
        }
      }
    }

    setIsGenerating(false);
    setStep("export");
  }

  // ── Export DOCX ─────────────────────────────────────────────────────────────

  async function exportDocx() {
    setIsExporting(true);
    const res = await fetch("/api/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: proposal,
        sections: proposalSections,
        title: rfpData?.title ?? projectName ?? "Proposal",
      }),
    });

    if (res.ok) {
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(rfpData?.title ?? projectName ?? "proposal").replace(/\s+/g, "_")}.docx`;
      a.click();
      URL.revokeObjectURL(url);
    }
    setIsExporting(false);
  }

  // ── Create project in Supabase ──────────────────────────────────────────────
  // (simplified: we just generate a client-side UUID for now and let the API handle persistence)
  function startProject() {
    const id = crypto.randomUUID();
    setProjectId(id);
  }

  const canParse =
    (websiteUrl.trim() || capabilityText.trim() || capabilityFile || rfpText.trim()) &&
    projectId;

  const canGenerate = companyInfo && capabilityData && rfpData && projectId;

  // ─── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      {/* Header */}
      <header className="border-b border-gray-800 bg-gray-900/80 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto max-w-5xl px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold text-white">ProposalAI</h1>
            <p className="text-xs text-gray-500">Government Contract Proposal Generator</p>
          </div>
          {/* Step indicator */}
          <div className="hidden sm:flex items-center gap-2 text-xs">
            {(["input", "parsing", "review", "generating", "export"] as Step[]).map(
              (s, i) => (
                <div key={s} className="flex items-center gap-2">
                  {i > 0 && <span className="text-gray-700">›</span>}
                  <span
                    className={`px-2 py-1 rounded capitalize ${
                      step === s
                        ? "bg-blue-600 text-white font-semibold"
                        : "text-gray-500"
                    }`}
                  >
                    {s}
                  </span>
                </div>
              )
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10 space-y-8">

        {/* ── STEP 1: Input ───────────────────────────────────────────────── */}
        {step === "input" && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl font-bold">New Proposal Project</h2>
              <p className="text-gray-400 mt-1 text-sm">
                Provide your company website, capability statement, and the RFP. We&apos;ll
                extract everything automatically.
              </p>
            </div>

            {/* Project name */}
            <SectionCard title="Project">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label>Project Name</Label>
                  <Input
                    value={projectName}
                    onChange={setProjectName}
                    placeholder="e.g. USDA Cloud Migration Bid"
                  />
                </div>
              </div>
              {!projectId && (
                <div className="mt-3">
                  <Btn
                    onClick={startProject}
                    disabled={!projectName.trim()}
                  >
                    Create Project
                  </Btn>
                </div>
              )}
              {projectId && (
                <p className="mt-2 text-xs text-green-400">
                  Project created — ID: {projectId}
                </p>
              )}
            </SectionCard>

            {/* Website */}
            <SectionCard title="Company Website">
              <Label>Website URL</Label>
              <Input
                value={websiteUrl}
                onChange={setWebsiteUrl}
                placeholder="https://yourcompany.com"
                type="url"
              />
              <p className="mt-1 text-xs text-gray-500">
                We&apos;ll use Firecrawl to scrape it and extract company info, services, team
                bios, and tone.
              </p>
            </SectionCard>

            {/* Capability Statement */}
            <SectionCard title="Capability Statement">
              <div className="space-y-3">
                <div>
                  <Label>Upload PDF</Label>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".pdf"
                    onChange={(e) => setCapabilityFile(e.target.files?.[0] ?? null)}
                    className="block text-sm text-gray-400 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-gray-700 file:text-gray-200 file:text-sm file:cursor-pointer hover:file:bg-gray-600"
                  />
                  {capabilityFile && (
                    <p className="mt-1 text-xs text-green-400">{capabilityFile.name}</p>
                  )}
                </div>
                <div className="flex items-center gap-3 text-xs text-gray-500">
                  <hr className="flex-1 border-gray-700" />
                  or paste text
                  <hr className="flex-1 border-gray-700" />
                </div>
                <Textarea
                  value={capabilityText}
                  onChange={setCapabilityText}
                  placeholder="Paste your capability statement text here…"
                  rows={5}
                />
              </div>
            </SectionCard>

            {/* RFP */}
            <SectionCard title="RFP / Solicitation">
              <Label>Paste RFP Text</Label>
              <Textarea
                value={rfpText}
                onChange={setRfpText}
                placeholder="Paste the full RFP text here, including scope, evaluation criteria, instructions, and page limits…"
                rows={10}
              />
            </SectionCard>

            {/* Pricing */}
            <SectionCard title="Pricing">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label>Total Proposed Price</Label>
                  <Input
                    value={pricing.total_price}
                    onChange={(v) => setPricing((p) => ({ ...p, total_price: v }))}
                    placeholder="e.g. $2,450,000"
                  />
                </div>
                <div>
                  <Label>Other Direct Costs (ODCs)</Label>
                  <Input
                    value={pricing.other_direct_costs ?? ""}
                    onChange={(v) =>
                      setPricing((p) => ({ ...p, other_direct_costs: v }))
                    }
                    placeholder="e.g. $150,000 for travel"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label>Pricing Notes</Label>
                  <Textarea
                    value={pricing.notes ?? ""}
                    onChange={(v) => setPricing((p) => ({ ...p, notes: v }))}
                    placeholder="Any additional context for the price volume…"
                    rows={3}
                  />
                </div>
              </div>
            </SectionCard>

            <div className="flex justify-end">
              <Btn onClick={runParsing} disabled={!canParse}>
                Extract & Parse All Sources →
              </Btn>
            </div>
          </div>
        )}

        {/* ── STEP 2: Parsing ─────────────────────────────────────────────── */}
        {step === "parsing" && (
          <div className="space-y-6">
            <h2 className="text-2xl font-bold">Extracting Data</h2>
            <p className="text-gray-400 text-sm">
              Running 3 parallel extraction jobs…
            </p>
            <div className="space-y-3">
              {websiteUrl && (
                <div className="flex items-center justify-between rounded-xl border border-gray-800 bg-gray-900 px-5 py-4">
                  <div>
                    <p className="font-medium text-sm">Website Scrape</p>
                    <p className="text-xs text-gray-500">{websiteUrl}</p>
                  </div>
                  <StatusBadge status={parseStatus.website} />
                </div>
              )}
              {(capabilityFile || capabilityText) && (
                <div className="flex items-center justify-between rounded-xl border border-gray-800 bg-gray-900 px-5 py-4">
                  <div>
                    <p className="font-medium text-sm">Capability Statement</p>
                    <p className="text-xs text-gray-500">
                      {capabilityFile ? capabilityFile.name : "Pasted text"}
                    </p>
                  </div>
                  <StatusBadge status={parseStatus.capability} />
                </div>
              )}
              {rfpText && (
                <div className="flex items-center justify-between rounded-xl border border-gray-800 bg-gray-900 px-5 py-4">
                  <div>
                    <p className="font-medium text-sm">RFP</p>
                    <p className="text-xs text-gray-500">
                      {rfpText.length.toLocaleString()} characters
                    </p>
                  </div>
                  <StatusBadge status={parseStatus.rfp} />
                </div>
              )}
            </div>
            {Object.entries(parseErrors).map(([k, v]) => (
              <div key={k} className="rounded-lg bg-red-950 border border-red-800 px-4 py-3 text-sm text-red-300">
                <strong className="capitalize">{k}:</strong> {v}
              </div>
            ))}
          </div>
        )}

        {/* ── STEP 3: Review ──────────────────────────────────────────────── */}
        {step === "review" && (
          <div className="space-y-6">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-2xl font-bold">Review Extracted Data</h2>
                <p className="text-gray-400 text-sm mt-1">
                  Verify the extracted data below before generating the proposal.
                </p>
              </div>
              <Btn onClick={() => setStep("input")} variant="secondary">
                ← Back
              </Btn>
            </div>

            {companyInfo && (
              <SectionCard title="Company Info">
                <dl className="space-y-2 text-sm">
                  <div>
                    <dt className="text-gray-400">Name</dt>
                    <dd>{companyInfo.name}</dd>
                  </div>
                  <div>
                    <dt className="text-gray-400">Description</dt>
                    <dd>{companyInfo.description}</dd>
                  </div>
                  <div>
                    <dt className="text-gray-400">Services</dt>
                    <dd className="flex flex-wrap gap-1 mt-1">
                      {companyInfo.services.map((s) => (
                        <span key={s} className="px-2 py-0.5 rounded bg-gray-800 text-xs">
                          {s}
                        </span>
                      ))}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-gray-400">Tone</dt>
                    <dd className="italic">{companyInfo.tone}</dd>
                  </div>
                </dl>
              </SectionCard>
            )}

            {capabilityData && (
              <SectionCard title="Capability Statement">
                <dl className="space-y-2 text-sm">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <dt className="text-gray-400 text-xs">CAGE</dt>
                      <dd className="font-mono">{capabilityData.cage_code || "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-400 text-xs">UEI</dt>
                      <dd className="font-mono">{capabilityData.uei || "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-400 text-xs">NAICS</dt>
                      <dd>{capabilityData.naics_codes.join(", ") || "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-400 text-xs">Certifications</dt>
                      <dd>{capabilityData.certifications.join(", ") || "—"}</dd>
                    </div>
                  </div>
                  <div>
                    <dt className="text-gray-400">Core Competencies</dt>
                    <dd className="flex flex-wrap gap-1 mt-1">
                      {capabilityData.core_competencies.map((c) => (
                        <span key={c} className="px-2 py-0.5 rounded bg-gray-800 text-xs">
                          {c}
                        </span>
                      ))}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-gray-400">Past Performance ({capabilityData.past_performance.length})</dt>
                    <dd className="space-y-1 mt-1">
                      {capabilityData.past_performance.map((p, i) => (
                        <div key={i} className="rounded bg-gray-800 px-3 py-2 text-xs">
                          <span className="font-semibold">{p.agency}</span>
                          {p.contract_number && ` · ${p.contract_number}`}
                          {p.value && ` · ${p.value}`}
                        </div>
                      ))}
                    </dd>
                  </div>
                </dl>
              </SectionCard>
            )}

            {rfpData && (
              <SectionCard title="RFP">
                <dl className="space-y-2 text-sm">
                  <div>
                    <dt className="text-gray-400">Title</dt>
                    <dd className="font-medium">{rfpData.title}</dd>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div>
                      <dt className="text-gray-400 text-xs">Agency</dt>
                      <dd>{rfpData.agency || "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-400 text-xs">Solicitation #</dt>
                      <dd className="font-mono text-xs">{rfpData.solicitation_number || "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-400 text-xs">Deadline</dt>
                      <dd>{rfpData.deadline || "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-400 text-xs">Set-Aside</dt>
                      <dd>{rfpData.set_aside || "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-400 text-xs">NAICS</dt>
                      <dd>{rfpData.naics_code || "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-400 text-xs">Period</dt>
                      <dd>{rfpData.period_of_performance || "—"}</dd>
                    </div>
                  </div>
                  <div>
                    <dt className="text-gray-400">Evaluation Criteria</dt>
                    <dd className="space-y-1 mt-1">
                      {rfpData.eval_criteria.map((c, i) => (
                        <div key={i} className="rounded bg-gray-800 px-3 py-2 text-xs flex justify-between">
                          <span className="font-semibold">{c.factor}</span>
                          <span className="text-gray-400">{c.weight}</span>
                        </div>
                      ))}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-gray-400">Required Sections</dt>
                    <dd className="flex flex-wrap gap-1 mt-1">
                      {rfpData.required_sections.map((s) => (
                        <span key={s} className="px-2 py-0.5 rounded bg-blue-950 text-blue-300 text-xs">
                          {s}
                        </span>
                      ))}
                    </dd>
                  </div>
                </dl>
              </SectionCard>
            )}

            <div className="flex justify-end">
              <Btn onClick={generateProposal} disabled={!canGenerate}>
                Generate Proposal with Claude →
              </Btn>
            </div>
          </div>
        )}

        {/* ── STEP 4: Generating ──────────────────────────────────────────── */}
        {(step === "generating" || (step === "export" && proposal)) && (
          <div className="space-y-6">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-2xl font-bold">
                  {isGenerating ? "Generating Proposal…" : "Proposal Complete"}
                </h2>
                {isGenerating && (
                  <p className="text-gray-400 text-sm mt-1">
                    Claude is writing your proposal section by section.
                  </p>
                )}
              </div>
              {!isGenerating && step === "export" && (
                <Btn onClick={exportDocx} disabled={isExporting} variant="success">
                  {isExporting ? "Exporting…" : "Download DOCX"}
                </Btn>
              )}
            </div>

            <div className="rounded-xl border border-gray-800 bg-gray-900 p-6">
              <pre className="whitespace-pre-wrap text-sm text-gray-200 leading-relaxed font-sans">
                {proposal}
                {isGenerating && (
                  <span className="inline-block w-2 h-4 bg-blue-400 ml-0.5 animate-pulse" />
                )}
              </pre>
            </div>
          </div>
        )}

        {/* ── STEP 5: Export (no proposal shown again, just actions) ──────── */}
        {step === "export" && !proposal && (
          <div className="text-center py-20">
            <h2 className="text-2xl font-bold">Proposal Ready</h2>
            <p className="text-gray-400 mt-2">Your proposal has been generated and saved.</p>
            <div className="mt-6 flex justify-center gap-3">
              <Btn onClick={exportDocx} disabled={isExporting} variant="success">
                {isExporting ? "Exporting…" : "Download DOCX"}
              </Btn>
              <Btn onClick={() => { setStep("input"); setProposal(""); }} variant="secondary">
                New Project
              </Btn>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
