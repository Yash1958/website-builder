'use strict';

require('dotenv').config();

const config = {
  // ── API Keys (all optional — system works without them) ──
  groqApiKey: process.env.GROQ_API_KEY || null,
  googlePlacesApiKey: process.env.GOOGLE_PLACES_API_KEY || null,

  // ── Geography ──
  targetCities: (process.env.TARGET_CITIES || 'Mumbai,Delhi,Bangalore,Hyderabad,Pune,Chennai,Ahmedabad,Jaipur,Surat,Lucknow,Indore,Bhopal,Nagpur,Vadodara,Coimbatore').split(',').map(c => c.trim()),

  // ── Business Categories + OSM Tag Mapping ──
  categories: [
    { label: 'Dental Clinic',       osmKey: 'amenity',  osmValue: 'dentist',       fitScore: 10, keywords: ['dental', 'dentist', 'teeth', 'orthodont'] },
    { label: 'Dermatologist',       osmKey: 'amenity',  osmValue: 'clinic',        fitScore: 9,  keywords: ['dermat', 'skin', 'cosmet', 'laser'] },
    { label: 'General Clinic',      osmKey: 'amenity',  osmValue: 'clinic',        fitScore: 8,  keywords: ['clinic', 'physician', 'doctor', 'medical'] },
    { label: 'Beauty Salon',        osmKey: 'shop',     osmValue: 'beauty',        fitScore: 9,  keywords: ['salon', 'beauty', 'parlour', 'parlor'] },
    { label: 'Hair Salon',          osmKey: 'shop',     osmValue: 'hairdresser',   fitScore: 8,  keywords: ['hair', 'barber', 'unisex'] },
    { label: 'Spa',                 osmKey: 'leisure',  osmValue: 'spa',           fitScore: 9,  keywords: ['spa', 'wellness', 'massage', 'relaxation'] },
    { label: 'Diagnostic Center',   osmKey: 'amenity',  osmValue: 'hospital',      fitScore: 9,  keywords: ['diagnost', 'pathology', 'lab', 'imaging'] },
    { label: 'Physiotherapy',       osmKey: 'amenity',  osmValue: 'physiotherapist', fitScore: 8, keywords: ['physio', 'rehab', 'ortho', 'chiro'] },
    { label: 'Coaching Center',     osmKey: 'amenity',  osmValue: 'school',        fitScore: 7,  keywords: ['coaching', 'tutor', 'academy', 'institute', 'classes'] },
    { label: 'Eye Clinic',          osmKey: 'amenity',  osmValue: 'optometrist',   fitScore: 8,  keywords: ['eye', 'optic', 'vision', 'optom'] },
  ],

  // ── City Tier Mapping (Affordability Proxy) ──
  cityTiers: {
    tier1: ['Mumbai', 'Delhi', 'Bangalore', 'Hyderabad', 'Chennai', 'Kolkata', 'Pune', 'Ahmedabad'],
    tier2: ['Jaipur', 'Surat', 'Lucknow', 'Indore', 'Bhopal', 'Nagpur', 'Vadodara', 'Coimbatore', 'Patna', 'Ludhiana', 'Agra', 'Nashik', 'Rajkot', 'Meerut', 'Varanasi', 'Aurangabad', 'Amritsar', 'Visakhapatnam', 'Vijayawada', 'Madurai'],
  },

  // ── Scoring Weights ──
  scoring: {
    reviewCount:   { weight: 0.30, tiers: [{ min: 200, score: 10 }, { min: 100, score: 8.5 }, { min: 50, score: 7 }, { min: 25, score: 5 }, { min: 10, score: 3 }, { min: 0, score: 1 }] },
    rating:        { weight: 0.20 },
    businessFit:   { weight: 0.25 },
    affordability: { weight: 0.25 },
  },

  // ── Qualification ──
  scoreThreshold: parseFloat(process.env.SCORE_THRESHOLD) || 7.0,
  topPercent:     parseInt(process.env.TOP_PERCENT) || 20,

  // ── Scraping ──
  minLeads:       parseInt(process.env.MIN_LEADS) || 50,
  delayMin:       parseInt(process.env.SCRAPE_DELAY_MIN) || 1500,
  delayMax:       parseInt(process.env.SCRAPE_DELAY_MAX) || 3500,
  maxConcurrent:  parseInt(process.env.MAX_CONCURRENT_REQUESTS) || 3,

  // ── Output ──
  outputDir: process.env.OUTPUT_DIR || './output',

  // ── Overpass API (OpenStreetMap — completely free) ──
  overpassEndpoints: [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  ],

  // ── Groq (free tier) ──
  groqModel: 'llama-3.1-8b-instant',
  groqEndpoint: 'https://api.groq.com/openai/v1/chat/completions',
};

module.exports = config;
