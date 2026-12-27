import type { MortgageInput, MortgageResult } from '../calculators/mortgage';
import type { PledgeInput, PledgeResult } from '../calculators/pledge';

export type MortgageMetrics = {
  loanAmountTwd: number; annualRatePct: number; termYears: number; graceYears: number;
  monthlyIncomeTwd: number; debtToIncomePct: number; stressRatePct?: number;
};
export type PledgeMetrics = {
  collateralValueTwd: number; loanAmountTwd: number; annualRatePct: number;
  maintenanceRatioPct: number; marginCallRatioPct: number; dropToCallPct: number; liquidationRatioPct?: number;
};
export type HealthCheckRequest = { tool: 'mortgage'; metrics: MortgageMetrics } | { tool: 'pledge'; metrics: PledgeMetrics };
export type HealthCheckAvailability = { request: HealthCheckRequest; reason?: never } | { request?: never; reason: string };

const between = (n: unknown, min: number, max: number): n is number =>
  typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;

type Bounds = readonly [number, number, boolean?];
const MORTGAGE: Record<keyof MortgageMetrics, Bounds> = {
  loanAmountTwd: [0, 500_000_000], annualRatePct: [0, 30], termYears: [1, 50, true],
  graceYears: [0, 10, true], monthlyIncomeTwd: [1, 100_000_000], debtToIncomePct: [0, 500],
  stressRatePct: [0, 30],
};
const PLEDGE: Record<keyof PledgeMetrics, Bounds> = {
  collateralValueTwd: [1, 1_000_000_000], loanAmountTwd: [0, 1_000_000_000], annualRatePct: [0, 30],
  maintenanceRatioPct: [0, 5000], marginCallRatioPct: [100, 300], dropToCallPct: [0, 100],
  liquidationRatioPct: [100, 300],
};

export function validRequest(request: HealthCheckRequest): boolean {
  const bounds: Record<string, Bounds> = request.tool === 'mortgage' ? MORTGAGE : PLEDGE;
  const optional = request.tool === 'mortgage' ? 'stressRatePct' : 'liquidationRatioPct';
  const metrics = request.metrics as Record<string, unknown>;
  if (Object.keys(metrics).some((key) => !Object.hasOwn(bounds, key))) return false;
  return Object.entries(bounds).every(([key, [min, max, integer]]) =>
    (key === optional && !Object.hasOwn(metrics, key)) ||
    (between(metrics[key], min, max) && (!integer || Number.isInteger(metrics[key]))));
}

function availability(request: HealthCheckRequest): HealthCheckAvailability {
  return validRequest(request) ? { request } : { reason: '目前數值超出 AI 健檢支援範圍，本機試算仍可照常使用。' };
}

export function mortgageHealthCheck(input: MortgageInput, result: MortgageResult): HealthCheckAvailability {
  if (input.monthlyIncome === undefined || result.burdenRatio === null || !result.derived) {
    return { reason: 'AI 健檢需要虛構情境的每月收入（進階設定）。未填寫時不會代入假設數值。' };
  }
  if (input.segments.length !== 1 || input.termMonths % 12 !== 0 || input.graceMonths % 12 !== 0) {
    return { reason: 'AI 健檢目前只支援單一固定利率、整年貸款期數與整年寬限期，不會將其他情境四捨五入。' };
  }
  return availability({ tool: 'mortgage', metrics: {
    loanAmountTwd: result.derived.principal,
    annualRatePct: input.segments[0]!.annualRate * 100, termYears: input.termMonths / 12,
    graceYears: input.graceMonths / 12, monthlyIncomeTwd: input.monthlyIncome,
    debtToIncomePct: result.burdenRatio * 100,
  } });
}

export function pledgeHealthCheck(input: PledgeInput, result: PledgeResult): HealthCheckAvailability {
  if (result.maintenance === null || (!result.atOrBelowThreshold && result.dropToThreshold === null)) {
    return { reason: '無借款或不適用維持率的情境，不需要 AI 健檢。' };
  }
  return availability({ tool: 'pledge', metrics: {
    collateralValueTwd: input.collateralValue, loanAmountTwd: input.loanAmount,
    annualRatePct: input.annualRate * 100, maintenanceRatioPct: result.maintenance * 100,
    marginCallRatioPct: input.warningRatio * 100,
    dropToCallPct: result.atOrBelowThreshold ? 0 : result.dropToThreshold! * 100,
  } });
}
