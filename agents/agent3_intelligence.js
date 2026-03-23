/**
 * ╔══════════════════════════════════════════════════════════════╗
 * ║  AGENT 3 — PAIN POINT + SALES INTELLIGENCE ENGINE          ║
 * ║  Input:  qualified_leads.json                               ║
 * ║  Output: enriched_leads.json                                ║
 * ╚══════════════════════════════════════════════════════════════╝
 *
 * For each qualified lead, generates:
 *   1. Personalized pain point analysis (by business type)
 *   2. Value proposition mapping
 *   3. ROI justification (receptionist salary vs AI cost)
 *   4. Cold call script (30-45 sec opener)
 *   5. Cold email draft (high-conversion, <150 words)
 *
 * AI Strategy:
 *   PRIMARY:  Groq API free tier (Llama-3.1-8B) — 14,400 req/day free
 *   FALLBACK: Rule-based template engine (zero dependencies)
 */

'use strict';

const config = require('../config/config');
const logger = require('../utils/logger');
const { randomDelay, withRetry } = require('../utils/delay');
const { loadJSON, saveJSON } = require('../utils/storage');

const AGENT = 'AGENT-3';

// ─────────────────────────────────────────────────────────────
// PAIN POINT DATABASE (Business-Type Specific)
// ─────────────────────────────────────────────────────────────

const PAIN_PROFILES = {
  dental: {
    triggers: ['dental', 'dentist', 'orthodont', 'teeth'],
    painPoints: [
      'Patients call to book but reach voicemail — they book with a competitor instead.',
      'Front desk staff spend 40–60% of their day just answering the same 5 questions.',
      'Appointment cancellations go untracked — slots sit empty and revenue leaks.',
      'After 7 PM or on Sundays, calls go unanswered — peak-time revenue lost.',
      'Staff turnover at front desk means patient data handling is inconsistent.',
    ],
    roiAngle: 'A dental receptionist costs ₹18,000–₹25,000/month. Our AI handles 80% of front-desk tasks at ₹7,000/month — saving ₹11,000+ with zero sick days.',
    urgencyHook: 'The average dental clinic misses 15–20 calls per week. At ₹500 average treatment, that\'s ₹30,000–₹40,000 in monthly lost revenue.',
  },
  salon: {
    triggers: ['salon', 'beauty', 'parlou', 'parlor', 'spa', 'wellness', 'hair'],
    painPoints: [
      'Walk-ins clash with appointments — stylists are interrupted while with clients.',
      'Customers call for availability, get no answer, and book elsewhere (Urbanclap/Nykaa).',
      'No-show appointments waste chair time worth ₹800–₹2,000 per slot.',
      'Manual WhatsApp booking is chaotic — double bookings happen regularly.',
      'Reminders aren\'t sent — customers forget, no-show rate stays high.',
    ],
    roiAngle: 'At ₹1,200 average bill, just 6 recovered no-shows per month = ₹7,200 recovered — our system pays for itself before the month ends.',
    urgencyHook: 'Beauty businesses on Urbanclap pay 20–30% commission per booking. Own your bookings for ₹7,000/month flat instead.',
  },
  diagnostic: {
    triggers: ['diagnost', 'pathol', 'lab', 'imaging', 'radiol', 'scan'],
    painPoints: [
      'Patients call for reports, appointment slots, and test prep questions — overwhelming front desk.',
      'High call volumes during morning hours cause long hold times — patients give up.',
      'Report-ready notifications are sent manually — staff waste hours on routine calls.',
      'Referral doctors call for urgent slots and can\'t get through — they stop referring.',
      'Night-time and weekend calls go unanswered — emergency patient bookings are lost.',
    ],
    roiAngle: 'Each missed urgent scan booking = ₹1,500–₹5,000 in lost revenue. The AI captures every call 24/7 at ₹7,000/month.',
    urgencyHook: 'Diagnostic labs with 24/7 AI answering see 35% more online+call bookings in the first 30 days.',
  },
  clinic: {
    triggers: ['clinic', 'physician', 'doctor', 'medical', 'dermat', 'physio', 'eye', 'optic'],
    painPoints: [
      'Patients call during OPD hours when staff is tied up — calls go missed.',
      'Appointment rescheduling creates chaos on paper registers or WhatsApp groups.',
      'New patient onboarding questions (timing, fees, parking) flood incoming calls.',
      'The doctor runs late — patients aren\'t notified — they arrive, wait, get frustrated.',
      'No follow-up reminders = patients skip follow-up appointments = revenue leaks.',
    ],
    roiAngle: 'A clinic receptionist costs ₹15,000–₹22,000/month. Our AI handles 100% of scheduling at ₹7,000 — no training, no leave, no errors.',
    urgencyHook: 'Clinics using AI answering report 25% fewer patient complaints about accessibility within 60 days.',
  },
  coaching: {
    triggers: ['coach', 'tutor', 'academy', 'institute', 'classes', 'educat'],
    painPoints: [
      'Parents call for batch timings and fees — counsellors spend hours on repetitive questions.',
      'Admission inquiries come after hours — hot leads go cold by morning.',
      'Demo class scheduling is done manually on WhatsApp — confirmations are missed.',
      'Exam result seasons bring 10× call volume — staff can\'t handle it.',
      'Trial session no-shows are high — no automated reminder system exists.',
    ],
    roiAngle: 'One converted admission = ₹15,000–₹60,000 annual revenue. The AI ensures zero inquiry goes unanswered — even at 11 PM.',
    urgencyHook: 'Coaching institutes that respond to inquiries within 5 minutes are 8× more likely to convert. AI answers in under 3 rings.',
  },
};

// Default for unrecognized categories
const DEFAULT_PAIN_PROFILE = {
  painPoints: [
    'Incoming calls go unanswered during peak hours — customers go to competitors.',
    'Front desk staff handle repetitive inquiries instead of high-value tasks.',
    'No automated appointment confirmation or reminder system — no-shows are high.',
    'After-hours calls are completely missed — revenue walks out the door.',
    'Manual booking systems lead to errors, double-bookings, and frustrated customers.',
  ],
  roiAngle: 'Traditional receptionist: ₹18,000–₹25,000/month. Our AI Voice Receptionist: ₹7,000/month. Same coverage, zero downtime.',
  urgencyHook: 'Businesses that miss 3+ calls/day lose an average of ₹45,000/month in potential revenue.',
};

// ─────────────────────────────────────────────────────────────
// PAIN POINT MATCHER
// ─────────────────────────────────────────────────────────────

function matchPainProfile(lead) {
  const text = `${lead.businessName} ${lead.category || ''}`.toLowerCase();

  for (const [, profile] of Object.entries(PAIN_PROFILES)) {
    if (profile.triggers.some(t => text.includes(t))) return profile;
  }
  return DEFAULT_PAIN_PROFILE;
}

// ─────────────────────────────────────────────────────────────
// RULE-BASED PITCH GENERATOR (Zero-API Fallback)
// ─────────────────────────────────────────────────────────────

function generatePitchRuleBased(lead, profile) {
  const name     = lead.businessName;
  const city     = lead.city;
  const category = lead.category || 'business';

  // Select top 3 pain points most relevant to their score
  const topPainPoints = profile.painPoints.slice(0, 3);

  // ── Cold Call Script ──────────────────────────────────────
  const coldCallScript = `
Hi, am I speaking with the owner or manager of ${name}?

[YES] Great! My name is [YOUR NAME] — I work with clinics and businesses in ${city} to help them stop losing customers to missed calls.

Quick question — how many calls does your team miss on a typical weekday, especially during busy hours or after 7 PM?

[PAUSE — let them answer]

That's exactly what I hear from most ${category}s. The problem is, every missed call is a patient or customer who just called your competition.

We've built an AI Voice Receptionist that answers every call, books appointments into your calendar automatically, and sends reminders — all at ₹7,000/month. That's less than half what a front desk staff costs.

Can I send you a 2-minute demo recording on WhatsApp so you can hear it in action?

[YES] Perfect. What's the best number for that?
[NO/HESITANT] Completely fair. Can I just send you one message — zero commitment? You decide from there.
`.trim();

  // ── Cold Email Draft ──────────────────────────────────────
  const coldEmail = `
Subject: Missed calls are costing ${name} customers every day

Hi [OWNER NAME],

I noticed ${name} has great reviews in ${city} — which tells me you're already doing the hard part right.

Here's a common issue I see with growing ${category}s like yours:

${topPainPoints[0]}

${topPainPoints[1]}

We solve this with an AI Voice Receptionist that:
✅ Answers every call — 24/7, including nights and weekends
✅ Books appointments directly into your Google Calendar
✅ Sends automatic reminders 30 mins before each slot
✅ Costs ₹7,000/month (vs ₹18,000+ for front desk staff)

${profile.roiAngle}

Can I send you a 2-minute audio demo?

No sales call. No commitment. Just a quick listen.

Reply "YES" and I'll send it right over.

Best,
[YOUR NAME]
[YOUR NUMBER]
`.trim();

  // ── Value Proposition ─────────────────────────────────────
  const valueProp = {
    headline: `Replace your ₹18,000/month receptionist with AI at ₹7,000/month`,
    benefits: [
      '24/7 call answering — zero missed calls, ever',
      'Automatic appointment booking + Google Calendar sync',
      'SMS/WhatsApp reminders reduce no-shows by up to 40%',
      'No training, no sick leave, no HR headaches',
      'Setup in 48 hours — goes live with your existing number',
    ],
    roi: profile.roiAngle,
    urgency: profile.urgencyHook,
  };

  return {
    topPainPoints,
    valueProp,
    coldCallScript,
    coldEmail,
    generatedBy: 'rule-based-template',
  };
}

// ─────────────────────────────────────────────────────────────
// GROQ API PITCH GENERATOR (AI-Enhanced, Free Tier)
// ─────────────────────────────────────────────────────────────

async function generatePitchViaGroq(lead, profile) {
  if (!config.groqApiKey) throw new Error('No Groq API key configured');

  const { default: fetch } = await import('node-fetch');

  const systemPrompt = `You are a senior B2B sales copywriter in India specializing in AI automation for small businesses.
Write extremely concise, punchy, revenue-focused sales copy.
Never use buzzwords. Always anchor to specific INR numbers.
Tone: Practical, direct, founder-to-founder.`;

  const userPrompt = `
Business: ${lead.businessName}
City: ${lead.city}
Category: ${lead.category}
Rating: ${lead.rating} (${lead.reviewCount} reviews)
Qualification Score: ${lead.qualificationScore}/10

Known Pain Points for this business type:
${profile.painPoints.slice(0, 3).join('\n')}

ROI Context:
${profile.roiAngle}

Generate EXACTLY this JSON structure (no markdown, no explanation):
{
  "topPainPoints": ["pain1", "pain2", "pain3"],
  "personalizedInsight": "one sentence specific to THIS business based on their data",
  "coldCallScript": "full cold call script, 45-60 seconds",
  "coldEmail": "subject line + email body, under 150 words",
  "valueProp": {
    "headline": "one powerful headline",
    "roi": "specific ROI statement with INR numbers"
  }
}
`.trim();

  const body = {
    model: config.groqModel,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user',   content: userPrompt },
    ],
    temperature: 0.7,
    max_tokens: 1200,
    response_format: { type: 'json_object' },
  };

  const res = await fetch(config.groqEndpoint, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${config.groqApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25000),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Groq API error ${res.status}: ${err}`);
  }

  const data = await res.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error('Empty Groq response');

  const parsed = JSON.parse(content);
  parsed.generatedBy = 'groq-llama-3.1-8b';

  // Fill in missing fields from rule-based as backup
  const fallback = generatePitchRuleBased(lead, profile);
  return {
    topPainPoints:       parsed.topPainPoints       || fallback.topPainPoints,
    personalizedInsight: parsed.personalizedInsight || null,
    valueProp:           parsed.valueProp           || fallback.valueProp,
    coldCallScript:      parsed.coldCallScript      || fallback.coldCallScript,
    coldEmail:           parsed.coldEmail           || fallback.coldEmail,
    generatedBy:         parsed.generatedBy,
  };
}

// ─────────────────────────────────────────────────────────────
// ENRICHMENT ORCHESTRATOR
// ─────────────────────────────────────────────────────────────

async function enrichLead(lead, index, total) {
  logger.debug(AGENT, `[${index + 1}/${total}] Enriching: ${lead.businessName} (${lead.city})`);

  const profile = matchPainProfile(lead);
  let pitch;

  // Try AI first, fall back to templates
  if (config.groqApiKey) {
    try {
      pitch = await withRetry(() => generatePitchViaGroq(lead, profile), 2, 3000);
      await randomDelay(500, 1200); // rate limit buffer
    } catch (err) {
      logger.warn(AGENT, `  Groq failed for ${lead.businessName}, using templates. Error: ${err.message}`);
      pitch = generatePitchRuleBased(lead, profile);
    }
  } else {
    pitch = generatePitchRuleBased(lead, profile);
  }

  return {
    ...lead,
    salesIntelligence: {
      businessTypeProfile: matchedProfileName(lead),
      topPainPoints:       pitch.topPainPoints,
      personalizedInsight: pitch.personalizedInsight || null,
      valueProp:           pitch.valueProp,
      coldCallScript:      pitch.coldCallScript,
      coldEmail:           pitch.coldEmail,
      pitchStrategy: generatePitchStrategy(lead),
      generatedBy:         pitch.generatedBy,
      enrichedAt:          new Date().toISOString(),
    },
  };
}

function matchedProfileName(lead) {
  const text = `${lead.businessName} ${lead.category || ''}`.toLowerCase();
  for (const [key, profile] of Object.entries(PAIN_PROFILES)) {
    if (profile.triggers.some(t => text.includes(t))) return key;
  }
  return 'general';
}

function generatePitchStrategy(lead) {
  const tier = lead.prospectTier;
  const score = lead.qualificationScore;

  if (tier === 'PRIORITY') {
    return {
      approach: 'Direct founder outreach — WhatsApp voice note + follow-up call within 24 hrs',
      channel: 'WhatsApp → Phone → Email',
      timing: 'Call between 10 AM–12 PM or 4 PM–6 PM (after OPD/peak hours)',
      messageType: 'ROI-first: lead with the revenue recovery number, not features',
      followUp: 'Day 1: WhatsApp + voice note. Day 3: Cold call. Day 7: Email with case study.',
      priority: 'HIGH',
    };
  } else if (tier === 'HIGH_INTENT') {
    return {
      approach: 'Email + WhatsApp sequence — let them warm up before a call',
      channel: 'Email → WhatsApp → Phone',
      timing: 'Send email at 9 AM Tuesday–Thursday (highest open rates)',
      messageType: 'Problem-first: acknowledge their pain, then offer demo',
      followUp: 'Day 1: Email. Day 4: WhatsApp. Day 10: Call.',
      priority: 'MEDIUM',
    };
  } else {
    return {
      approach: 'Cold email sequence — low-touch nurture',
      channel: 'Email → Retarget on WhatsApp if no response in 7 days',
      timing: 'Standard email cadence',
      messageType: 'Educational: share a stat or case study, soft pitch',
      followUp: 'Day 1: Email. Day 7: Follow-up email. Day 14: WhatsApp.',
      priority: 'LOW',
    };
  }
}

// ─────────────────────────────────────────────────────────────
// MAIN EXPORT
// ─────────────────────────────────────────────────────────────

async function run(inputLeads = null) {
  logger.separator('AGENT 3 — PAIN POINT + SALES INTELLIGENCE ENGINE');

  const qualifiedLeads = inputLeads || loadJSON('qualified_leads.json');
  if (!qualifiedLeads || qualifiedLeads.length === 0) {
    logger.error(AGENT, 'No qualified leads found. Run Agents 1 & 2 first.');
    throw new Error('No qualified leads to enrich.');
  }

  const mode = config.groqApiKey ? 'Groq AI (Llama-3.1-8B)' : 'Rule-Based Templates';
  logger.info(AGENT, `Enriching ${qualifiedLeads.length} leads using: ${mode}`);

  const enriched = [];
  for (let i = 0; i < qualifiedLeads.length; i++) {
    const lead = qualifiedLeads[i];
    try {
      const enrichedLead = await enrichLead(lead, i, qualifiedLeads.length);
      enriched.push(enrichedLead);
    } catch (err) {
      logger.warn(AGENT, `Failed to enrich ${lead.businessName}: ${err.message}`);
      enriched.push({ ...lead, salesIntelligence: null, enrichmentError: err.message });
    }
  }

  const filePath = saveJSON('enriched_leads.json', enriched);
  logger.info(AGENT, `Saved ${enriched.length} enriched leads → ${filePath}`);

  return enriched;
}

// Direct execution
if (require.main === module) {
  run().then(leads => {
    console.log(`\nAgent 3 complete. ${leads.length} leads enriched.`);
    process.exit(0);
  }).catch(err => {
    console.error('Agent 3 failed:', err);
    process.exit(1);
  });
}

module.exports = { run, matchPainProfile, generatePitchRuleBased };
