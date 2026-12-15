/**
 * Demo portfolio for "Brightwater Services", a FICTIONAL service company.
 * All numbers are invented for demonstration. Measurements are generated with a fixed seed,
 * so the demo is identical on every load.
 */
import type { Portfolio, Process } from "../src/portfolio";

/** Small deterministic PRNG (mulberry32). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** n durations in minutes, log-normally distributed around `median`, rounded to 0.1. */
export function generateSeries(seed: number, n: number, median: number, sigma: number): number[] {
  const rnd = mulberry32(seed);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const u1 = Math.max(rnd(), 1e-12);
    const u2 = rnd();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2); // Box-Muller
    out.push(Math.max(0.5, Math.round(median * Math.exp(sigma * z) * 10) / 10));
  }
  return out;
}

export const DEMO_DISCLAIMER = "Brightwater Services is a fictional company. All figures are invented for demonstration.";

export function brightwater(): Portfolio {
  const processes: Process[] = [
    {
      id: "p1", name: "Supplier invoice processing", department: "Finance",
      description: "Invoices arrive as PDF by email; staff key them into the accounting system and match them to purchase orders.",
      tasksPerMonth: 420, hourlyRate: 48,
      // 12 regular measurements plus one outlier (a 38-minute case with a missing purchase order).
      baseline: { kind: "measured", values: [...generateSeries(3, 12, 9, 0.18), 38], reincluded: [] },
      savingPct: 0.7, realisationPct: 0.6,
      costs: { implementationCost: 8000, softwareCostYearly: 1200, aiApiCostYearly: 600, maintenanceCostYearly: 900 },
      feasibility: { standardisation: null, dataQuality: 3, systems: 4, exceptions: 4, risk: 2 },
    },
    {
      id: "p2", name: "Customer email triage", department: "Customer Service",
      description: "Every incoming email is read, categorised and forwarded. Each agent does it differently, so durations vary a lot.",
      tasksPerMonth: 1500, hourlyRate: 38,
      // High variation on purpose (sigma 0.7): the tool should say "standardise first".
      baseline: { kind: "measured", values: generateSeries(1, 14, 4, 0.7), reincluded: [] },
      savingPct: 0.6, realisationPct: 0.5,
      costs: { implementationCost: 7000, softwareCostYearly: 1800, aiApiCostYearly: 1500, maintenanceCostYearly: 1200 },
      feasibility: { standardisation: null, dataQuality: 3, systems: 4, exceptions: 3, risk: 4 },
    },
    {
      id: "p3", name: "Customer onboarding data entry", department: "Customer Service",
      description: "New customer details are copied from a web form into the CRM and the billing system.",
      tasksPerMonth: 180, hourlyRate: 40,
      baseline: { kind: "measured", values: generateSeries(3, 10, 15, 0.15), reincluded: [] },
      savingPct: 0.75, realisationPct: 0.6,
      costs: { implementationCost: 14000, softwareCostYearly: 900, aiApiCostYearly: 300, maintenanceCostYearly: 1000 },
      feasibility: { standardisation: null, dataQuality: 4, systems: 3, exceptions: 3, risk: 3 },
    },
    {
      id: "p4", name: "Service request dispatching", department: "Operations",
      description: "Requests from phone, email and a portal are assigned to field teams based on skills and availability.",
      tasksPerMonth: 900, hourlyRate: 42,
      baseline: { kind: "measured", values: generateSeries(2, 8, 6, 0.2), reincluded: [] },
      savingPct: 0.55, realisationPct: 0.6,
      costs: { implementationCost: 38000, softwareCostYearly: 3000, aiApiCostYearly: 1200, maintenanceCostYearly: 3000 },
      feasibility: { standardisation: null, dataQuality: 3, systems: 2, exceptions: 2, risk: 3 },
    },
    {
      id: "p5", name: "Monthly management reporting pack", department: "Finance",
      description: "Figures are collected from three spreadsheets and assembled into one report for management.",
      tasksPerMonth: 4, hourlyRate: 60,
      baseline: { kind: "range", min: 90, likely: 120, max: 240 },
      savingPct: 0.5, realisationPct: 0.5,
      costs: { implementationCost: 4000, softwareCostYearly: 300, aiApiCostYearly: 0, maintenanceCostYearly: 300 },
      feasibility: { standardisation: null, dataQuality: 4, systems: 3, exceptions: 4, risk: 4 },
    },
    {
      id: "p6", name: "Timesheet completeness checks", department: "HR",
      description: "HR checks that every employee has submitted a timesheet and sends reminders.",
      tasksPerMonth: 100, hourlyRate: 35,
      baseline: { kind: "single", minutes: 5 },
      savingPct: 0.6, realisationPct: 0.5,
      costs: { implementationCost: 2500, softwareCostYearly: 0, aiApiCostYearly: 0, maintenanceCostYearly: 200 },
      feasibility: { standardisation: null, dataQuality: 5, systems: 4, exceptions: 4, risk: 4 },
    },
    {
      id: "p7", name: "Holiday request approvals", department: "HR",
      description: "Managers approve holiday requests by email; HR updates the planning sheet.",
      tasksPerMonth: 60, hourlyRate: 35,
      baseline: { kind: "range", min: 2, likely: 3, max: 6 },
      savingPct: 0.6, realisationPct: 0.4,
      costs: { implementationCost: 1500, softwareCostYearly: 0, aiApiCostYearly: 0, maintenanceCostYearly: 100 },
      feasibility: { standardisation: null, dataQuality: 5, systems: 4, exceptions: 4, risk: 4 },
    },
    {
      id: "p8", name: "Board pack assembly", department: "Finance",
      description: "Twice a month, a manual compilation from five systems, with scanned documents and many exceptions; a legal review is mandatory.",
      tasksPerMonth: 2, hourlyRate: 70,
      baseline: { kind: "single", minutes: 240 },
      savingPct: 0.4, realisationPct: 0.3,
      costs: { implementationCost: 25000, softwareCostYearly: 600, aiApiCostYearly: 600, maintenanceCostYearly: 1500 },
      feasibility: { standardisation: null, dataQuality: 1, systems: 1, exceptions: 1, risk: 1 },
    },
  ];
  return {
    schemaVersion: 1,
    name: "Brightwater Services (fictional demo)",
    horizonYears: 3,
    thresholds: { impact: null, effort: null },
    waveStarts: { wave1: 0, wave2: 3, backlog: 6 },
    processes,
  };
}
