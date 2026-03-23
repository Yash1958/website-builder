/**
 * ╔══════════════════════════════════════════════════════════════╗
 * ║  AGENT 2 — LEAD SCORING & QUALIFICATION ENGINE              ║
 * ║  Input:  raw_leads.json                                     ║
 * ║  Output: scored_leads.json (with qualification flag)        ║
 * ╚══════════════════════════════════════════════════════════════╝
 *
 * SCORING FORMULA (out of 10):
 *
 *   Score = (reviewScore × 0.30)
 *         + (ratingScore × 0.20)
 *         + (fitScore    × 0.25)
 *         + (affordScore × 0.25)
 *
 * Qualification:
 *   Score ≥ 7.0 → HIGH INTENT PROSPECT
 *   Top 20% of shortlist → PRIORITY PROSPECT
 */

'use strict';

const config  = require('../config/config');
const logger  = require('../utils/logger');
const { loadJSON, saveJSON } = require('../utils/storage');

const AGENT = 'AGENT-2';

// ─────────────────────────────────────────────────────────────
// SCORING COMPONENTS
// ─────────────────────────────────────────────────────────────

/**
 * Review Count Score (proxy for business demand)
 * High review counts = active business = more calls to handle
 *
 * Tiers:
 *  200+  → 10 (very busy, high volume)
 *  100+  → 8.5
 *   50+  → 7.0  (minimum viable — our sweet spot)
 *   25+  → 5.0
 *   10+  → 3.0
 *   <10  → 1.0  (probably new or inactive)
 */
function scoreReviewCount(count) {
  if (count === null || count === undefined) return 3.0; // assume average if unknown
  if (count >= 200) return 10.0;
  if (count >= 100) return 8.5;
  if (count >= 50)  return 7.0;
  if (count >= 25)  return 5.0;
  if (count >= 10)  return 3.0;
  return 1.0;
}

/**
 * Rating Score (quality + customer trust indicator)
 * Higher rating → more referrals → more inbound calls
 *
 * 4.5+ → 10
 * 4.0+ → 8
 * 3.5+ → 5
 * 3.0+ → 3
 * <3.0 → 1
 */
function scoreRating(rating) {
  if (rating === null || rating === undefined) return 5.0; // neutral if unknown
  if (rating >= 4.5) return 10.0;
  if (rating >= 4.0) return 8.0;
  if (rating >= 3.5) return 5.0;
  if (rating >= 3.0) return 3.0;
  return 1.0;
}

/**
 * Business Type Fit Score
 * How appointment-dependent and call-heavy is this business type?
 *
 * Loaded from config (set during category definition).
 * Falls back to keyword inference from business name.
 */
function scoreBusinessFit(lead) {
  // Use pre-calculated fit score from discovery if available
  if (lead.categoryFitScore) return lead.categoryFitScore;

  const name = (lead.businessName + ' ' + (lead.category || '')).toLowerCase();

  // Exact keyword matching
  if (/dental|dentist|orthodont|teeth/.test(name)) return 10;
  if (/dermat|skin clinic|laser clinic|cosmet/.test(name)) return 9;
  if (/salon|beauty parlou|spa|wellness/.test(name)) return 9;
  if (/diagnost|pathol|lab|imaging|radiol/.test(name)) return 9;
  if (/clinic|polyclinic|physician|medical/.test(name)) return 8;
  if (/physio|rehab|orthopae/.test(name)) return 8;
  if (/eye|optic|optom|vision/.test(name)) return 8;
  if (/coach|tutor|academy|institute|classes/.test(name)) return 7;
  if (/hospital/.test(name)) return 6; // too large to target
  if (/pharmacy|chemist/.test(name)) return 4;

  return 5; // unknown — neutral
}

/**
 * Affordability Score (can they pay ₹7K–₹10K/month?)
 *
 * Signals used:
 *   1. City tier (Tier 1 = higher revenue businesses)
 *   2. Review count (proxy for revenue / customer volume)
 *   3. Rating (higher-rated businesses invest in quality)
 *   4. Has website (basic digital maturity)
 *   5. Business type (salons/clinics typically margin-rich)
 */
function scoreAffordability(lead) {
  let score = 5.0; // baseline

  // City tier adjustment
  const city = (lead.city || '').trim();
  if (config.cityTiers.tier1.some(c => c.toLowerCase() === city.toLowerCase())) {
    score += 2.0; // Tier 1 cities → higher spending capacity
  } else if (config.cityTiers.tier2.some(c => c.toLowerCase() === city.toLowerCase())) {
    score += 1.0; // Tier 2 → moderate
  }

  // Review count proxy for revenue
  const reviews = lead.reviewCount || 0;
  if (reviews >= 100) score += 2.0;
  else if (reviews >= 50) score += 1.0;
  else if (reviews < 10) score -= 1.5;

  // Rating proxy for quality investment
  const rating = lead.rating || 0;
  if (rating >= 4.5) score += 1.0;
  else if (rating < 3.5) score -= 0.5;

  // Has website → digitally aware, more likely to invest in automation
  if (lead.website) score += 0.5;

  // Business type affordability
  const name = (lead.businessName + ' ' + (lead.category || '')).toLowerCase();
  if (/dental|dermat|cosmetic/.test(name)) score += 1.0;  // Premium segments
  if (/spa|luxury|premium/.test(name))     score += 0.5;
  if (/free|govt|government/.test(name))   score -= 3.0;  // Govt/free clinics unlikely

  return Math.min(10, Math.max(0, score));
}

// ─────────────────────────────────────────────────────────────
// COMPOSITE SCORE
// ─────────────────────────────────────────────────────────────

/**
 * Compute final weighted score (0–10) for a lead.
 *
 * Returns detailed breakdown for transparency.
 */
function computeScore(lead) {
  const components = {
    reviewCount:   { raw: scoreReviewCount(lead.reviewCount),   weight: 0.30 },
    rating:        { raw: scoreRating(lead.rating),             weight: 0.20 },
    businessFit:   { raw: scoreBusinessFit(lead),               weight: 0.25 },
    affordability: { raw: scoreAffordability(lead),             weight: 0.25 },
  };

  let total = 0;
  for (const [, v] of Object.entries(components)) {
    v.weighted = parseFloat((v.raw * v.weight).toFixed(3));
    total += v.weighted;
  }

  return {
    total:      parseFloat(total.toFixed(2)),
    components,
  };
}

// ─────────────────────────────────────────────────────────────
// QUALIFICATION LOGIC
// ─────────────────────────────────────────────────────────────

function qualify(scoredLeads) {
  const threshold = config.scoreThreshold;

  // Filter by absolute score threshold
  const highIntent = scoredLeads.filter(l => l.qualificationScore >= threshold);

  // Also take top N% regardless (ensures min coverage even if few pass threshold)
  const sortedAll = [...scoredLeads].sort((a, b) => b.qualificationScore - a.qualificationScore);
  const topN = Math.ceil(sortedAll.length * (config.topPercent / 100));
  const topSlice = sortedAll.slice(0, topN);

  // Union of both criteria
  const qualifiedIds = new Set([...highIntent, ...topSlice].map(l => l.id));
  const qualified = scoredLeads
    .filter(l => qualifiedIds.has(l.id))
    .sort((a, b) => b.qualificationScore - a.qualificationScore);

  // Tier segmentation
  for (const lead of qualified) {
    if (lead.qualificationScore >= 8.5) {
      lead.prospectTier = 'PRIORITY';
    } else if (lead.qualificationScore >= 7.0) {
      lead.prospectTier = 'HIGH_INTENT';
    } else {
      lead.prospectTier = 'WARM';
    }
  }

  return { qualified, rejected: scoredLeads.filter(l => !qualifiedIds.has(l.id)) };
}

// ─────────────────────────────────────────────────────────────
// MAIN EXPORT
// ─────────────────────────────────────────────────────────────

async function run(inputLeads = null) {
  logger.separator('AGENT 2 — LEAD SCORING & QUALIFICATION');

  const rawLeads = inputLeads || loadJSON('raw_leads.json');
  if (!rawLeads || rawLeads.length === 0) {
    logger.error(AGENT, 'No raw leads found. Run Agent 1 first.');
    throw new Error('No raw leads to score.');
  }

  logger.info(AGENT, `Scoring ${rawLeads.length} raw leads...`);

  const scoredLeads = rawLeads.map(lead => {
    const scoring = computeScore(lead);

    return {
      ...lead,
      qualificationScore: scoring.total,
      scoreBreakdown: {
        reviewCount:   { score: scoring.components.reviewCount.raw,   weighted: scoring.components.reviewCount.weighted,   weight: '30%' },
        rating:        { score: scoring.components.rating.raw,        weighted: scoring.components.rating.weighted,        weight: '20%' },
        businessFit:   { score: scoring.components.businessFit.raw,   weighted: scoring.components.businessFit.weighted,   weight: '25%' },
        affordability: { score: scoring.components.affordability.raw, weighted: scoring.components.affordability.weighted, weight: '25%' },
      },
      scoredAt: new Date().toISOString(),
    };
  });

  // Sort descending
  scoredLeads.sort((a, b) => b.qualificationScore - a.qualificationScore);

  // Qualify
  const { qualified, rejected } = qualify(scoredLeads);

  // Stats
  const stats = {
    totalScored:     scoredLeads.length,
    qualified:       qualified.length,
    rejected:        rejected.length,
    priority:        qualified.filter(l => l.prospectTier === 'PRIORITY').length,
    highIntent:      qualified.filter(l => l.prospectTier === 'HIGH_INTENT').length,
    warm:            qualified.filter(l => l.prospectTier === 'WARM').length,
    avgScore:        parseFloat((scoredLeads.reduce((s, l) => s + l.qualificationScore, 0) / scoredLeads.length).toFixed(2)),
    scoreThreshold:  config.scoreThreshold,
    topPercent:      config.topPercent,
  };

  logger.info(AGENT, 'Scoring complete', stats);

  // Save outputs
  saveJSON('scored_leads.json', scoredLeads);
  saveJSON('qualified_leads.json', qualified);

  logger.info(AGENT, `Saved scored_leads.json (${scoredLeads.length}) and qualified_leads.json (${qualified.length})`);

  return { scoredLeads, qualified, rejected, stats };
}

// Direct execution
if (require.main === module) {
  run().then(({ stats }) => {
    console.log('\nAgent 2 complete:', stats);
    process.exit(0);
  }).catch(err => {
    console.error('Agent 2 failed:', err);
    process.exit(1);
  });
}

module.exports = { run, computeScore, scoreReviewCount, scoreRating, scoreBusinessFit, scoreAffordability };
