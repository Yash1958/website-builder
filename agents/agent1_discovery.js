/**
 * ╔══════════════════════════════════════════════════════════════╗
 * ║  AGENT 1 — LEAD DISCOVERY ENGINE                            ║
 * ║  Sources: Overpass API (OSM) + Google Maps Scraper          ║
 * ║  Output:  raw_leads.json (50+ leads per run)                ║
 * ╚══════════════════════════════════════════════════════════════╝
 *
 * Strategy:
 *  1. PRIMARY:  Overpass API (OpenStreetMap) — structured, 100% free
 *  2. SECONDARY: Google Maps web scraper (Playwright stealth) — enriched data
 *  3. DEDUP:    Normalize phone + name to eliminate duplicates
 */

'use strict';

const config      = require('../config/config');
const logger      = require('../utils/logger');
const { randomDelay, withRetry } = require('../utils/delay');
const { saveJSON } = require('../utils/storage');

const AGENT = 'AGENT-1';

// ─────────────────────────────────────────────────────────────
// CITY → LAT/LON LOOKUP (avoids paying for Geocoding API)
// ─────────────────────────────────────────────────────────────
const CITY_COORDS = {
  Mumbai:        { lat: 19.0760, lon: 72.8777, radius: 15000 },
  Delhi:         { lat: 28.6139, lon: 77.2090, radius: 18000 },
  Bangalore:     { lat: 12.9716, lon: 77.5946, radius: 14000 },
  Hyderabad:     { lat: 17.3850, lon: 78.4867, radius: 14000 },
  Pune:          { lat: 18.5204, lon: 73.8567, radius: 12000 },
  Chennai:       { lat: 13.0827, lon: 80.2707, radius: 14000 },
  Ahmedabad:     { lat: 23.0225, lon: 72.5714, radius: 12000 },
  Jaipur:        { lat: 26.9124, lon: 75.7873, radius: 12000 },
  Surat:         { lat: 21.1702, lon: 72.8311, radius: 10000 },
  Lucknow:       { lat: 26.8467, lon: 80.9462, radius: 10000 },
  Indore:        { lat: 22.7196, lon: 75.8577, radius: 10000 },
  Bhopal:        { lat: 23.2599, lon: 77.4126, radius: 10000 },
  Nagpur:        { lat: 21.1458, lon: 79.0882, radius: 10000 },
  Vadodara:      { lat: 22.3072, lon: 73.1812, radius: 10000 },
  Coimbatore:    { lat: 11.0168, lon: 76.9558, radius: 10000 },
  Patna:         { lat: 25.5941, lon: 85.1376, radius: 8000  },
  Ludhiana:      { lat: 30.9010, lon: 75.8573, radius: 8000  },
  Agra:          { lat: 27.1767, lon: 78.0081, radius: 8000  },
  Nashik:        { lat: 19.9975, lon: 73.7898, radius: 8000  },
  Visakhapatnam: { lat: 17.6868, lon: 83.2185, radius: 8000  },
};

// ─────────────────────────────────────────────────────────────
// OVERPASS API SCRAPER (OpenStreetMap — Zero Cost)
// ─────────────────────────────────────────────────────────────

/**
 * Build an Overpass QL query for a given category + city bbox.
 * Uses "around" radius so we don't need exact bbox coordinates.
 */
function buildOverpassQuery(osmKey, osmValue, lat, lon, radius) {
  return `
[out:json][timeout:25];
(
  node["${osmKey}"="${osmValue}"](around:${radius},${lat},${lon});
  way["${osmKey}"="${osmValue}"](around:${radius},${lat},${lon});
  relation["${osmKey}"="${osmValue}"](around:${radius},${lat},${lon});
);
out center tags;
`.trim();
}

async function fetchOverpass(query, endpointIndex = 0) {
  const { default: fetch } = await import('node-fetch');
  const endpoint = config.overpassEndpoints[endpointIndex % config.overpassEndpoints.length];
  const body = new URLSearchParams({ data: query });

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'LeadSystemBot/1.0' },
    body: body.toString(),
    signal: AbortSignal.timeout(30000),
  });

  if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
  return res.json();
}

function parseOverpassElement(el, category, city) {
  const tags = el.tags || {};
  const lat  = el.lat  || el.center?.lat;
  const lon  = el.lon  || el.center?.lon;

  const name    = tags.name || tags['name:en'] || tags.brand || null;
  const phone   = tags.phone || tags['contact:phone'] || tags['contact:mobile'] || null;
  const email   = tags.email || tags['contact:email'] || null;
  const website = tags.website || tags['contact:website'] || null;
  const street  = tags['addr:street'] || '';
  const suburb  = tags['addr:suburb'] || tags['addr:city'] || '';

  if (!name) return null;

  return {
    id:           `osm_${el.id}`,
    businessName: name,
    phone:        normalizePhone(phone),
    email:        email ? email.toLowerCase().trim() : null,
    website:      website || null,
    city:         city,
    address:      [street, suburb].filter(Boolean).join(', ') || null,
    category:     category.label,
    lat:          lat || null,
    lon:          lon || null,
    rating:       null,          // OSM doesn't carry ratings — enriched via scraper
    reviewCount:  null,
    source:       'OpenStreetMap',
    rawTags:      tags,
  };
}

function normalizePhone(raw) {
  if (!raw) return null;
  // Strip spaces, dashes, parens; add +91 if local format
  let p = raw.replace(/[\s\-().]/g, '');
  if (p.startsWith('0'))  p = '+91' + p.slice(1);
  if (p.match(/^\d{10}$/)) p = '+91' + p;
  return p;
}

async function discoverViaOverpass(cities, categories) {
  logger.info(AGENT, `Starting Overpass discovery for ${cities.length} cities × ${categories.length} categories`);
  const leads = [];
  const seen  = new Set();

  for (const city of cities) {
    const coords = CITY_COORDS[city];
    if (!coords) { logger.warn(AGENT, `No coords for city: ${city}`); continue; }

    for (const cat of categories) {
      try {
        logger.debug(AGENT, `Querying OSM: ${city} / ${cat.label}`);
        const query = buildOverpassQuery(cat.osmKey, cat.osmValue, coords.lat, coords.lon, coords.radius);

        const data = await withRetry(() => fetchOverpass(query), 3, 2000);
        const elements = data.elements || [];

        let added = 0;
        for (const el of elements) {
          const lead = parseOverpassElement(el, cat, city);
          if (!lead || !lead.businessName) continue;

          // Additional keyword filtering to match category intent
          const nameLC = lead.businessName.toLowerCase();
          const isMatch = cat.keywords.some(kw => nameLC.includes(kw)) ||
                          // Accept if OSM tag exactly matches
                          (el.tags?.[cat.osmKey] === cat.osmValue);
          if (!isMatch) continue;

          const key = `${lead.businessName.toLowerCase()}_${city}`;
          if (seen.has(key)) continue;
          seen.add(key);

          lead.categoryFitScore = cat.fitScore;
          leads.push(lead);
          added++;
        }

        logger.info(AGENT, `  ${city}/${cat.label}: +${added} leads (total: ${leads.length})`);
        await randomDelay(800, 1800); // be polite to free API

      } catch (err) {
        logger.warn(AGENT, `  OSM query failed: ${city}/${cat.label}`, { error: err.message });
      }

      if (leads.length >= config.minLeads * 3) break; // generous buffer for scoring
    }

    if (leads.length >= config.minLeads * 3) break;
  }

  return leads;
}

// ─────────────────────────────────────────────────────────────
// GOOGLE MAPS SCRAPER (Playwright Stealth — Zero Cost)
// ─────────────────────────────────────────────────────────────

async function discoverViaGoogleMaps(queries) {
  logger.info(AGENT, 'Starting Google Maps scraper (Playwright stealth)');

  let browser;
  const leads = [];
  const seen  = new Set();

  try {
    // Dynamic import to avoid crash if playwright not installed
    const { chromium } = await import('playwright');

    browser = await chromium.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-blink-features=AutomationControlled',
        '--disable-dev-shm-usage',
        '--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      ],
    });

    for (const { city, category } of queries) {
      const searchQuery = `${category} in ${city} India`;
      logger.debug(AGENT, `  Google Maps: "${searchQuery}"`);

      const page = await browser.newPage();
      try {
        await page.setExtraHTTPHeaders({
          'Accept-Language': 'en-US,en;q=0.9',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        });

        const url = `https://www.google.com/maps/search/${encodeURIComponent(searchQuery)}`;
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.waitForTimeout(3000);

        // Scroll to load more results
        for (let i = 0; i < 5; i++) {
          await page.keyboard.press('End');
          await page.waitForTimeout(1500);
        }

        // Extract listing cards
        const results = await page.evaluate(() => {
          const cards = document.querySelectorAll('[data-result-index], .Nv2PK, [jsaction*="click:pane"]');
          const items = [];

          cards.forEach(card => {
            const nameEl   = card.querySelector('.qBF1Pd, .fontHeadlineSmall, [class*="fontHeadline"]');
            const ratingEl = card.querySelector('.MW4etd, .fontBodyMedium span[aria-label*="star"]');
            const reviewEl = card.querySelector('.UY7F9, [aria-label*="review"]');
            const typeEl   = card.querySelector('.W4Efsd:last-child .W4Efsd span, .DkEaL');
            const addrEl   = card.querySelector('.W4Efsd:nth-child(2), [data-item-id*="address"]');

            if (!nameEl) return;

            const ratingText  = ratingEl?.textContent?.trim() || '';
            const reviewText  = reviewEl?.textContent?.trim() || '';
            const reviewMatch = reviewText.match(/[\d,]+/);

            items.push({
              businessName: nameEl.textContent?.trim(),
              rating:       parseFloat(ratingText) || null,
              reviewCount:  reviewMatch ? parseInt(reviewMatch[0].replace(/,/g, '')) : null,
              category:     typeEl?.textContent?.trim() || null,
              address:      addrEl?.textContent?.trim() || null,
            });
          });

          return items;
        });

        for (const r of results) {
          if (!r.businessName) continue;
          const key = `${r.businessName.toLowerCase()}_${city}`;
          if (seen.has(key)) continue;
          seen.add(key);

          leads.push({
            id:           `gmaps_${Date.now()}_${Math.random().toString(36).slice(2)}`,
            businessName: r.businessName,
            phone:        null,   // requires clicking each listing; done in enrichment
            email:        null,
            website:      null,
            city:         city,
            address:      r.address,
            category:     r.category || category,
            rating:       r.rating,
            reviewCount:  r.reviewCount,
            source:       'GoogleMaps',
            categoryFitScore: getCategoryFit(category),
          });
        }

        logger.info(AGENT, `  Maps: ${city}/${category}: +${results.length} results`);

      } catch (pageErr) {
        logger.warn(AGENT, `  Page error: ${pageErr.message}`);
      } finally {
        await page.close();
        await randomDelay();
      }
    }

  } catch (err) {
    logger.warn(AGENT, 'Google Maps scraper unavailable (Playwright not installed). Using OSM only.', { error: err.message });
  } finally {
    if (browser) await browser.close();
  }

  return leads;
}

function getCategoryFit(categoryLabel) {
  const match = config.categories.find(c =>
    categoryLabel.toLowerCase().includes(c.label.toLowerCase()) ||
    c.keywords.some(k => categoryLabel.toLowerCase().includes(k))
  );
  return match ? match.fitScore : 5;
}

// ─────────────────────────────────────────────────────────────
// DEDUPLICATION
// ─────────────────────────────────────────────────────────────

function deduplicate(leads) {
  const seen = new Map();

  for (const lead of leads) {
    // Key: normalized name + city
    const key = `${lead.businessName.toLowerCase().replace(/[^a-z0-9]/g, '')}_${lead.city}`;

    if (!seen.has(key)) {
      seen.set(key, lead);
    } else {
      // Merge: prefer lead with more data (phone, rating, reviews)
      const existing = seen.get(key);
      seen.set(key, {
        ...existing,
        phone:       lead.phone       || existing.phone,
        email:       lead.email       || existing.email,
        website:     lead.website     || existing.website,
        rating:      lead.rating      || existing.rating,
        reviewCount: lead.reviewCount || existing.reviewCount,
      });
    }
  }

  return Array.from(seen.values());
}

// ─────────────────────────────────────────────────────────────
// MAIN EXPORT
// ─────────────────────────────────────────────────────────────

async function run(options = {}) {
  logger.separator('AGENT 1 — LEAD DISCOVERY ENGINE');

  const cities     = options.cities     || config.targetCities.slice(0, 8);
  const categories = options.categories || config.categories;

  // Build Google Maps queries (subset to avoid overloading)
  const gmapsQueries = [];
  for (const city of cities.slice(0, 5)) {
    for (const cat of categories.slice(0, 4)) {
      gmapsQueries.push({ city, category: cat.label });
    }
  }

  // Run both sources in parallel
  logger.info(AGENT, 'Running OSM + Google Maps discovery in parallel...');
  const [osmLeads, gmapsLeads] = await Promise.all([
    discoverViaOverpass(cities, categories),
    discoverViaGoogleMaps(gmapsQueries),
  ]);

  logger.info(AGENT, `Raw results — OSM: ${osmLeads.length}, GMaps: ${gmapsLeads.length}`);

  // Merge + deduplicate
  const allLeads  = deduplicate([...osmLeads, ...gmapsLeads]);
  logger.info(AGENT, `After deduplication: ${allLeads.length} unique leads`);

  // Add metadata
  const output = allLeads.map((lead, idx) => ({
    ...lead,
    discoveredAt: new Date().toISOString(),
    runId: options.runId || `run_${Date.now()}`,
  }));

  // Persist
  const filePath = saveJSON('raw_leads.json', output);
  logger.info(AGENT, `Saved ${output.length} raw leads → ${filePath}`);

  if (output.length < config.minLeads) {
    logger.warn(AGENT, `Only ${output.length} leads found (target: ${config.minLeads}). Try adding more cities.`);
  }

  return output;
}

// Allow direct execution
if (require.main === module) {
  run().then(leads => {
    console.log(`\nAgent 1 complete. ${leads.length} leads discovered.`);
    process.exit(0);
  }).catch(err => {
    console.error('Agent 1 failed:', err);
    process.exit(1);
  });
}

module.exports = { run };
