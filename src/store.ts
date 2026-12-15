/** Application state: the stored portfolio (localStorage with a safe fallback) and helpers to change it. */
import { brightwater } from "../data/demo-brightwater";
import type { Portfolio, Process } from "./portfolio";
import { loadFromStorage, saveToStorage } from "./storage";

let portfolio: Portfolio = loadFromStorage() ?? brightwater();

export const getPortfolio = (): Portfolio => portfolio;

export function setPortfolio(p: Portfolio): void {
  portfolio = p;
  saveToStorage(portfolio);
}

export function updatePortfolio(fn: (p: Portfolio) => void): void {
  fn(portfolio);
  saveToStorage(portfolio);
}

export function resetToDemo(): void {
  setPortfolio(brightwater());
}

export function emptyPortfolio(): Portfolio {
  return { schemaVersion: 1, name: "My portfolio", horizonYears: 3, thresholds: { impact: null, effort: null }, waveStarts: { wave1: 0, wave2: 3, backlog: 6 }, processes: [] };
}

export function newId(p: Portfolio): string {
  let n = p.processes.length + 1;
  while (p.processes.some((x) => x.id === `p${n}`)) n++;
  return `p${n}`;
}

export function newProcess(p: Portfolio, department: string): Process {
  return {
    id: newId(p), name: "New process", department, description: "", tasksPerMonth: 100, hourlyRate: 40,
    baseline: { kind: "single", minutes: 10 }, savingPct: 0.6, realisationPct: 0.5,
    costs: { implementationCost: 5000, softwareCostYearly: 0, aiApiCostYearly: 0, maintenanceCostYearly: 0 },
    feasibility: { standardisation: null, dataQuality: 3, systems: 3, exceptions: 3, risk: 3 },
  };
}
