/**
 * ╔══════════════════════════════════════════════════════════════╗
 * ║  AI RECEPTIONIST LEAD SYSTEM — MAIN PIPELINE ORCHESTRATOR   ║
 * ║                                                              ║
 * ║  Runs all 4 agents in sequence:                             ║
 * ║  Agent 1 → Discover → Agent 2 → Score → Agent 3 → Pitch    ║
 * ║  → Agent 4 → Export                                         ║
 * ╚══════════════════════════════════════════════════════════════╝
 *
 * Usage:
 *   node pipeline.js              — Full live run
 *   node pipeline.js --demo       — Demo with pre-built sample data
 *   node pipeline.js --skip-agent1 — Skip discovery (use existing raw_leads.json)
 */

'use strict';

require('dotenv').config();

const logger   = require('./utils/logger');
const { saveJSON, loadJSON } = require('./utils/storage');

const agent1 = require('./agents/agent1_discovery');
const agent2 = require('./agents/agent2_scoring');
const agent3 = require('./agents/agent3_intelligence');
const agent4 = require('./agents/agent4_output');

const args = process.argv.slice(2);
const IS_DEMO        = args.includes('--demo');
const SKIP_AGENT1    = args.includes('--skip-agent1');
const SKIP_AGENT2    = args.includes('--skip-agent2');
const ONLY_EXPORT    = args.includes('--only-export');

// ─────────────────────────────────────────────────────────────
// DEMO DATASET (realistic Indian business leads)
// ─────────────────────────────────────────────────────────────

const DEMO_LEADS = [
  { id: 'demo_001', businessName: 'SmileCare Dental Clinic', city: 'Pune', phone: '+912065432100', email: 'info@smilecarepune.com', website: 'https://smilecarepune.com', category: 'Dental Clinic', rating: 4.7, reviewCount: 312, source: 'Demo', address: 'FC Road, Shivajinagar, Pune', categoryFitScore: 10, discoveredAt: new Date().toISOString() },
  { id: 'demo_002', businessName: 'Glow & Groom Salon',      city: 'Mumbai', phone: '+912265432101', email: null, website: null, category: 'Beauty Salon', rating: 4.5, reviewCount: 218, source: 'Demo', address: 'Linking Road, Bandra West, Mumbai', categoryFitScore: 9, discoveredAt: new Date().toISOString() },
  { id: 'demo_003', businessName: 'Apex Diagnostic Centre',   city: 'Bangalore', phone: '+918065432102', email: 'appointments@apexdiag.in', website: 'https://apexdiag.in', category: 'Diagnostic Center', rating: 4.6, reviewCount: 487, source: 'Demo', address: 'Indiranagar 100ft Road, Bangalore', categoryFitScore: 9, discoveredAt: new Date().toISOString() },
  { id: 'demo_004', businessName: 'Dr. Mehta Skin & Laser Clinic', city: 'Ahmedabad', phone: '+917965432103', email: null, website: null, category: 'Dermatologist', rating: 4.8, reviewCount: 156, source: 'Demo', address: 'CG Road, Navrangpura, Ahmedabad', categoryFitScore: 9, discoveredAt: new Date().toISOString() },
  { id: 'demo_005', businessName: 'Tranquil Spa & Wellness',   city: 'Hyderabad', phone: '+914065432104', email: 'book@tranquilspa.com', website: 'https://tranquilspa.com', category: 'Spa', rating: 4.4, reviewCount: 93, source: 'Demo', address: 'Banjara Hills Road 1, Hyderabad', categoryFitScore: 9, discoveredAt: new Date().toISOString() },
  { id: 'demo_006', businessName: 'Bright Future Coaching Center', city: 'Jaipur', phone: '+914165432105', email: null, website: 'https://brightfuturejaipur.com', category: 'Coaching Center', rating: 4.3, reviewCount: 74, source: 'Demo', address: 'C-Scheme, Jaipur', categoryFitScore: 7, discoveredAt: new Date().toISOString() },
  { id: 'demo_007', businessName: 'ClearVision Eye Care',      city: 'Chennai', phone: '+914465432106', email: 'vision@clearvision.in', website: null, category: 'Eye Clinic', rating: 4.5, reviewCount: 201, source: 'Demo', address: 'Anna Nagar, Chennai', categoryFitScore: 8, discoveredAt: new Date().toISOString() },
  { id: 'demo_008', businessName: 'ActiveLife Physiotherapy',  city: 'Delhi', phone: '+911165432107', email: null, website: 'https://activelifephysio.com', category: 'Physiotherapy', rating: 4.6, reviewCount: 128, source: 'Demo', address: 'Vasant Kunj, New Delhi', categoryFitScore: 8, discoveredAt: new Date().toISOString() },
  { id: 'demo_009', businessName: 'Naturals Hair & Beauty',    city: 'Bangalore', phone: '+918065432108', email: 'hello@naturalssalon.in', website: 'https://naturalssalon.in', category: 'Hair Salon', rating: 4.2, reviewCount: 342, source: 'Demo', address: 'Koramangala 5th Block, Bangalore', categoryFitScore: 8, discoveredAt: new Date().toISOString() },
  { id: 'demo_010', businessName: 'City Care Polyclinic',      city: 'Surat', phone: '+912165432109', email: null, website: null, category: 'General Clinic', rating: 4.0, reviewCount: 58, source: 'Demo', address: 'Adajan, Surat', categoryFitScore: 8, discoveredAt: new Date().toISOString() },
  { id: 'demo_011', businessName: 'Perfect Smile Orthodontics', city: 'Pune', phone: '+912065432110', email: 'info@perfectsmile.co.in', website: 'https://perfectsmile.co.in', category: 'Dental Clinic', rating: 4.9, reviewCount: 89, source: 'Demo', address: 'Aundh, Pune', categoryFitScore: 10, discoveredAt: new Date().toISOString() },
  { id: 'demo_012', businessName: 'MediScan Radiology Center', city: 'Mumbai', phone: '+912265432111', email: null, website: null, category: 'Diagnostic Center', rating: 4.3, reviewCount: 167, source: 'Demo', address: 'Andheri West, Mumbai', categoryFitScore: 9, discoveredAt: new Date().toISOString() },
  { id: 'demo_013', businessName: 'Lotus Beauty Spa',          city: 'Lucknow', phone: '+915265432112', email: null, website: null, category: 'Spa', rating: 4.1, reviewCount: 45, source: 'Demo', address: 'Hazratganj, Lucknow', categoryFitScore: 9, discoveredAt: new Date().toISOString() },
  { id: 'demo_014', businessName: 'Dr. Sharma General Clinic', city: 'Indore', phone: '+917365432113', email: null, website: null, category: 'General Clinic', rating: 3.9, reviewCount: 32, source: 'Demo', address: 'Vijay Nagar, Indore', categoryFitScore: 8, discoveredAt: new Date().toISOString() },
  { id: 'demo_015', businessName: 'Elite Cuts & Style',        city: 'Chennai', phone: '+914465432114', email: 'elite@cuts.in', website: null, category: 'Hair Salon', rating: 4.4, reviewCount: 267, source: 'Demo', address: 'T Nagar, Chennai', categoryFitScore: 8, discoveredAt: new Date().toISOString() },
];

// ─────────────────────────────────────────────────────────────
// PIPELINE RUNNER
// ─────────────────────────────────────────────────────────────

async function runPipeline() {
  const startTime = Date.now();
  const runId = `run_${startTime}`;

  logger.separator('AI RECEPTIONIST LEAD SYSTEM v1.0');
  logger.info('PIPELINE', `Run ID: ${runId} | Mode: ${IS_DEMO ? 'DEMO' : 'LIVE'}${SKIP_AGENT1 ? ' | Skipping Agent 1' : ''}`);
  console.log('');

  let rawLeads, scoringResult, enrichedLeads, outputResult;

  try {
    // ── AGENT 1: LEAD DISCOVERY ────────────────────────────
    if (IS_DEMO) {
      logger.info('PIPELINE', 'Demo mode: loading built-in sample leads (15 records)');
      saveJSON('raw_leads.json', DEMO_LEADS);
      rawLeads = DEMO_LEADS;
    } else if (SKIP_AGENT1 || ONLY_EXPORT) {
      rawLeads = loadJSON('raw_leads.json');
      if (!rawLeads) throw new Error('raw_leads.json not found. Run without --skip-agent1 first.');
      logger.info('PIPELINE', `Agent 1 skipped — loaded ${rawLeads.length} existing leads`);
    } else {
      rawLeads = await agent1.run({ runId });
    }

    logger.info('PIPELINE', `Agent 1 complete: ${rawLeads.length} raw leads`);
    console.log('');

    // ── AGENT 2: SCORING & QUALIFICATION ──────────────────
    if (ONLY_EXPORT) {
      scoringResult = { qualified: loadJSON('qualified_leads.json'), stats: {} };
    } else if (SKIP_AGENT2) {
      scoringResult = { qualified: loadJSON('qualified_leads.json') || rawLeads, stats: {} };
    } else {
      scoringResult = await agent2.run(rawLeads);
    }

    const { qualified, stats } = scoringResult;
    logger.info('PIPELINE', `Agent 2 complete: ${qualified.length} qualified leads (threshold: ${stats.scoreThreshold})`);
    console.log('');

    // ── AGENT 3: SALES INTELLIGENCE ───────────────────────
    if (ONLY_EXPORT) {
      enrichedLeads = loadJSON('enriched_leads.json');
      if (!enrichedLeads) throw new Error('enriched_leads.json not found.');
    } else {
      enrichedLeads = await agent3.run(qualified);
    }

    logger.info('PIPELINE', `Agent 3 complete: ${enrichedLeads.length} leads enriched with sales intelligence`);
    console.log('');

    // ── AGENT 4: CRM OUTPUT ───────────────────────────────
    outputResult = await agent4.run(enrichedLeads);
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

    logger.separator('PIPELINE COMPLETE');
    logger.info('PIPELINE', `Total runtime: ${elapsed}s`);
    logger.info('PIPELINE', `Run ID: ${runId}`);

    return { rawLeads, qualified, enrichedLeads, outputResult, runId };

  } catch (err) {
    logger.error('PIPELINE', `Fatal error: ${err.message}`, { stack: err.stack });
    throw err;
  }
}

// ─────────────────────────────────────────────────────────────
// ENTRY POINT
// ─────────────────────────────────────────────────────────────

if (require.main === module) {
  runPipeline().then(() => {
    process.exit(0);
  }).catch(err => {
    console.error('\nPipeline failed:', err.message);
    process.exit(1);
  });
}

module.exports = { runPipeline };
