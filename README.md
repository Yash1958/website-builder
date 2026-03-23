# AI Receptionist Lead Generation System
## 4-Agent Autonomous Pipeline for India's SMB Market

A production-ready, **zero-cost** multi-agent system that finds, scores, and generates ready-to-close sales pitches for AI Voice Receptionist prospects across Indian cities.

---

## System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    PIPELINE ORCHESTRATOR                        │
│                      (pipeline.js)                              │
└──────────┬──────────────────────────────────────────────────────┘
           │
    ┌──────▼──────┐    ┌──────────────┐    ┌─────────────────┐    ┌──────────────┐
    │  AGENT 1    │───▶│   AGENT 2    │───▶│    AGENT 3      │───▶│   AGENT 4    │
    │  Discovery  │    │   Scoring    │    │  Intelligence   │    │  CRM Output  │
    │             │    │              │    │                 │    │              │
    │ • OSM API   │    │ • Review Wt  │    │ • Pain Points   │    │ • CSV Export │
    │ • GMaps     │    │ • Rating Wt  │    │ • Cold Script   │    │ • JSON CRM   │
    │ • Dedup     │    │ • Fit Wt     │    │ • Cold Email    │    │ • Summary    │
    │             │    │ • Afford Wt  │    │ • Groq AI / TPL │    │ • Priority   │
    └─────────────┘    └──────────────┘    └─────────────────┘    └──────────────┘
         │                   │                    │                      │
    raw_leads.json    scored_leads.json    enriched_leads.json    crm_output.csv
                      qualified_leads.json                        priority_leads.csv
                                                                  summary_report.json
```

---

## Data Flow

| Stage | Input | Output | Records |
|-------|-------|--------|---------|
| Agent 1 | City + Category queries | `raw_leads.json` | 100–300+ |
| Agent 2 | `raw_leads.json` | `qualified_leads.json` | Top 20% (score ≥ 7.0) |
| Agent 3 | `qualified_leads.json` | `enriched_leads.json` | All qualified |
| Agent 4 | `enriched_leads.json` | CSV + JSON + summary | All enriched |

---

## Lead Scoring Formula

```
Score (0–10) = (Review Count Score × 0.30)
             + (Rating Score       × 0.20)
             + (Business Fit Score × 0.25)
             + (Affordability Score × 0.25)
```

### Component Scoring Tables

**Review Count (30% weight)**
| Reviews | Score | Reasoning |
|---------|-------|-----------|
| 200+    | 10.0  | Very busy — high call volume |
| 100–199 | 8.5   | Active, growing business |
| 50–99   | 7.0   | Established — our sweet spot |
| 25–49   | 5.0   | Moderate activity |
| 10–24   | 3.0   | Low volume |
| < 10    | 1.0   | Inactive or new |

**Rating (20% weight)**
| Rating | Score | Reasoning |
|--------|-------|-----------|
| 4.5+   | 10.0  | Premium — high referral volume |
| 4.0+   | 8.0   | Quality business |
| 3.5+   | 5.0   | Average |
| 3.0+   | 3.0   | Below average |
| < 3.0  | 1.0   | Avoid |

**Business Fit (25% weight)**
| Category | Score | Why It Fits |
|----------|-------|-------------|
| Dental Clinic | 10 | Appointment-first, high call volume |
| Dermatologist | 9  | Consult-based, appointment booking |
| Beauty Salon/Spa | 9 | Booking-heavy, no-show prone |
| Diagnostic Center | 9 | High call volume for reports + slots |
| Physiotherapy | 8 | Regular session booking |
| General Clinic | 8  | Daily OPD + appointment mix |
| Coaching Center | 7 | Inquiry + demo scheduling |

**Affordability (25% weight)**
| Signal | Adjustment |
|--------|-----------|
| Tier 1 city | +2.0 |
| Tier 2 city | +1.0 |
| 100+ reviews | +2.0 |
| 50+ reviews | +1.0 |
| Rating ≥ 4.5 | +1.0 |
| Has website | +0.5 |
| Dental/Dermat/Cosmetic | +1.0 |
| Govt/Free keyword | −3.0 |

### Prospect Tiers
```
Score ≥ 8.5  →  PRIORITY     (contact within 24 hrs via WhatsApp)
Score ≥ 7.0  →  HIGH_INTENT  (email + WhatsApp sequence)
Score < 7.0  →  REJECTED     (nurture later)
```

---

## Free Data Sources

| Source | What We Get | Cost |
|--------|-------------|------|
| Overpass API (OpenStreetMap) | Business name, phone, address, category | FREE forever |
| Google Maps Scraper (Playwright) | Name, rating, reviews, category | FREE (own browser) |
| Groq API (Llama-3.1-8B) | AI-generated pitches | FREE (14,400 req/day) |
| Rule-Based Templates | Pitch fallback | FREE (no API needed) |

---

## Quick Start

### 1. Install Dependencies
```bash
npm install
npx playwright install chromium
```

### 2. Configure Environment
```bash
cp .env.example .env
# Optional: Add GROQ_API_KEY for AI-enhanced pitches
# Get free key at: https://console.groq.com
```

### 3. Run in Demo Mode (Instant — No API Calls)
```bash
node pipeline.js --demo
```

### 4. Run Live Pipeline
```bash
node pipeline.js
```

### 5. Skip Discovery (Use Existing Data)
```bash
node pipeline.js --skip-agent1
```

### 6. Run Individual Agents
```bash
node agents/agent1_discovery.js   # Discovery only
node agents/agent2_scoring.js     # Scoring only
node agents/agent3_intelligence.js # Pitch generation only
node agents/agent4_output.js      # Export only
```

---

## Output Files

```
output/
├── raw_leads.json          ← All discovered leads (100–300+)
├── scored_leads.json       ← All leads with scores
├── qualified_leads.json    ← Score ≥ 7.0 leads only
├── enriched_leads.json     ← With pain points + pitches
├── crm_output.csv          ← Full CRM spreadsheet (Excel-ready)
├── priority_leads.csv      ← PRIORITY tier only (immediate outreach)
├── high_intent_leads.csv   ← HIGH_INTENT tier
└── summary_report.json     ← Campaign statistics + revenue forecast
```

---

## n8n Workflow

Import `n8n_workflow.json` into your n8n instance:

1. Open n8n → Workflows → Import from File
2. Upload `n8n_workflow.json`
3. Configure credentials:
   - **Groq API**: Settings → Credentials → HTTP Header Auth → `Authorization: Bearer YOUR_GROQ_KEY`
   - **Google Sheets**: Settings → Credentials → Google OAuth2
   - **Slack** (optional): Settings → Credentials → Slack API
4. Update Google Sheets ID in the "Write to Google Sheets CRM" node
5. Click "Execute Workflow" or set weekly schedule

### n8n Workflow Nodes

```
Manual Trigger / Schedule Trigger
    ↓
Build Query Matrix (city × category combinations)
    ↓
Batch (3 queries at a time — rate limit safe)
    ↓
Fetch from Overpass API (OSM — free, no key needed)
    ↓
Parse & Clean OSM Data
    ↓
Score & Qualify Leads (score ≥ 7.0 filter)
    ↓
Generate Sales Intelligence (Groq AI) ←→ Template Fallback
    ↓
Merge AI + Template Outputs
    ↓
Format CRM Output
    ↓
Write to Google Sheets CRM + Build Summary Report
    ↓
Notify via Slack
```

---

## Sample Output (4 of 10 Leads)

| Business | City | Score | Tier | Phone | Pain Point 1 |
|----------|------|-------|------|-------|--------------|
| SmileCare Dental Clinic | Pune | 9.38 | PRIORITY | +912065432100 | Patients call during OPD peak — front desk can't answer — they book elsewhere |
| Glow & Groom Salon | Mumbai | 9.05 | PRIORITY | +912265432101 | Calls during chair hours go unanswered — customers book on Urbanclap (25% commission) |
| Apex Diagnostic Centre | Bangalore | 9.50 | PRIORITY | +918065432102 | Morning rush overwhelms front desk — hold times spike — patients hang up |
| Bright Future Coaching | Jaipur | 7.43 | HIGH_INTENT | +914165432105 | After-hours admission inquiries go cold overnight |

---

## Outreach Strategy

### PRIORITY Leads (Score 8.5+)
```
Day 1:  WhatsApp voice note (30 sec) — reference their Google reviews
Day 3:  Cold call (script in CRM output)
Day 7:  Email with ROI calculation + demo link
Day 14: Final follow-up — offer free 7-day trial
```

### HIGH_INTENT Leads (Score 7.0–8.4)
```
Day 1:  Cold email (personalized — from CRM output)
Day 4:  WhatsApp message (1 liner + demo request)
Day 10: Cold call
Day 17: Case study email
```

---

## Revenue Projection

Based on a typical pipeline run of 200 qualified leads:

```
PRIORITY leads:     ~40 (score 8.5+)
Conversion rate:    15% (conservative)
Closes expected:    6 clients
MRR at ₹8,500/mo:  ₹51,000/month
Annual revenue:     ₹6,12,000/year
```

**Break-even:** 1 client = ₹7,000/month from the AI system covers 1 sale/month operational cost.

---

## Technology Stack

| Component | Technology | Cost |
|-----------|-----------|------|
| Lead Discovery | Overpass API (OSM) | Free |
| Web Scraping | Playwright + Stealth | Free |
| Lead Scoring | Custom JS Logic | Free |
| AI Pitches | Groq Llama-3.1-8B | Free (14,400/day) |
| Pitch Fallback | Rule-Based Templates | Free |
| CSV Export | Native Node.js | Free |
| Automation | n8n (self-hosted) | Free |
| CRM Storage | Google Sheets | Free |

**Total monthly cost: ₹0**

---

## Configuration

Edit `config/config.js` or `.env` to customize:

```env
TARGET_CITIES=Mumbai,Delhi,Bangalore,Pune,Chennai
TARGET_CATEGORIES=dental clinic,beauty salon,diagnostic center
MIN_LEADS=50
SCORE_THRESHOLD=7.0
TOP_PERCENT=20
GROQ_API_KEY=your_key_here
```
