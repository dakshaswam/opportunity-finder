import type { TrackId } from '../tracks.js';

/**
 * What the discovery loop searches for, one query per search, round-robin.
 * Add a line to widen coverage. {Y} becomes the upcoming season's year
 * (from July onward that's next year: spring competitions and next summer's programs).
 */
const COMPETITIONS = [
  'undergraduate stock pitch competition {Y}',
  'intercollegiate stock pitch competition {Y} registration',
  'equity research challenge university students {Y}',
  'finance case competition undergraduate {Y}',
  'investment banking case competition undergraduate {Y}',
  'private equity case competition undergraduate {Y}',
  'venture capital investment competition undergraduate {Y}',
  'real estate case competition undergraduate {Y}',
  'value investing stock pitch competition students {Y}',
  'student portfolio management competition {Y}',
  'university trading competition students {Y}',
  'quantitative finance competition undergraduate {Y}',
  'sustainable investing ESG case competition students {Y}',
  'fintech case competition undergraduate {Y}',
  'business case competition open to all universities {Y}',
  '"stock pitch" competition "open to" undergraduates {Y}',
];

/** Internships, summer programs, startup programs, fellowships: weighted toward what F-1 students can do. */
const OPPORTUNITIES = [
  'summer {Y} internship program undergraduate international students eligible',
  'finance summer analyst {Y} sophomore program international students',
  'early insight program {Y} undergraduate finance application',
  'summer research program {Y} undergraduate open to international students',
  'student startup accelerator {Y} application university founders',
  'UT Austin student entrepreneurship program apply',
  'summer {Y} fellowship undergraduate stipend international students',
  'venture competition {Y} university student startups apply',
  '{Y} internship CPT international students undergraduate business',
  'freshman sophomore summer program {Y} finance consulting tech',
  'founder fellowship college students {Y} apply',
  'McCombs UT Austin summer program undergraduate {Y}',
  'quant trading internship {Y} undergraduate international students',
  'student venture capital fellowship {Y} apply',
  'summer school {Y} undergraduate scholarship international students business',
  'University of Texas at Austin student startup funding grant',
];

export function seasonYear(now = new Date()): number {
  return now.getMonth() >= 6 ? now.getFullYear() + 1 : now.getFullYear();
}

export type Query = { q: string; track: TrackId };

/**
 * One rotation, no query repeated: programs first (two per competition search, since that
 * list is newest), then the remaining competition searches.
 */
export function queries(now = new Date()): Query[] {
  const y = String(seasonYear(now));
  const fill = (t: string) => t.replaceAll('{Y}', y);
  const out: Query[] = [];
  const n = Math.max(COMPETITIONS.length, Math.ceil(OPPORTUNITIES.length / 2));
  for (let i = 0; i < n; i++) {
    if (OPPORTUNITIES[2 * i]) out.push({ q: fill(OPPORTUNITIES[2 * i]), track: 'opportunities' });
    if (COMPETITIONS[i]) out.push({ q: fill(COMPETITIONS[i]), track: 'competitions' });
    if (OPPORTUNITIES[2 * i + 1]) out.push({ q: fill(OPPORTUNITIES[2 * i + 1]), track: 'opportunities' });
  }
  return out;
}
