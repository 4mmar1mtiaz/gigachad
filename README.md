# ProposalAI — Government Contract Proposal Generator

A fullstack Next.js app that generates winning government contract proposals using Claude AI.

## Stack

- **Next.js 15** (App Router, TypeScript)
- **Supabase** — PostgreSQL database
- **Claude API** (claude-sonnet-4-6) — extraction + proposal generation
- **Firecrawl API** — JS-rendered website scraping
- **docx** — DOCX export

## Flow

```
Input → Scrape/Parse (3 parallel calls) → Review → Claude generates (streaming) → Export DOCX
```

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/scrape-website` | Scrape URL via Firecrawl, extract company info with Claude |
| `POST` | `/api/parse-capability` | Parse capability statement PDF or text |
| `POST` | `/api/parse-rfp` | Extract RFP structure (scope, eval criteria, etc.) |
| `POST` | `/api/generate-proposal` | Stream full proposal via Claude (SSE) |
| `POST` | `/api/export` | Download formatted DOCX |

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Set up environment variables

```bash
cp .env.example .env.local
```

Fill in `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
ANTHROPIC_API_KEY=your_anthropic_key
FIRECRAWL_API_KEY=your_firecrawl_key
```

### 3. Run Supabase migrations

In your Supabase dashboard → SQL Editor, run the contents of:

```
supabase/migrations/0001_init.sql
```

Or use the Supabase CLI:

```bash
supabase db push
```

### 4. Run the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Database Schema

```
projects       — one row per proposal job
inputs         — raw user inputs (URL, texts, pricing)
extracted_data — parsed JSON from all 3 sources
proposals      — generated proposal + edit history
```

## Getting API Keys

- **Anthropic**: https://console.anthropic.com
- **Firecrawl**: https://firecrawl.dev
- **Supabase**: https://supabase.com
