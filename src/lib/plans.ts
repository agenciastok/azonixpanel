export const PANEL_PLANS = [
  { value: "1", label: "1 ativo", limit: 1 },
  { value: "50", label: "50 ativos", limit: 50 },
  { value: "100", label: "100 ativos", limit: 100 },
  { value: "200", label: "200 ativos", limit: 200 },
  { value: "300", label: "300 ativos", limit: 300 },
  { value: "400", label: "400 ativos", limit: 400 },
  { value: "500", label: "500 ativos", limit: 500 },
  { value: "1000", label: "1000 ativos", limit: 1000 },
  { value: "unlimited", label: "Ilimitado", limit: null },
] as const;

export type PanelPlan = (typeof PANEL_PLANS)[number]["value"];

export const PANEL_PLAN_VALUES = PANEL_PLANS.map((item) => item.value) as [PanelPlan, ...PanelPlan[]];

export function isPanelPlan(value: string | null | undefined): value is PanelPlan {
  return PANEL_PLAN_VALUES.includes((value ?? "") as PanelPlan);
}

export function planLimit(plan: string | null | undefined): number | null {
  const found = PANEL_PLANS.find((item) => item.value === plan);
  return found ? found.limit : null;
}

export function planLabel(plan: string | null | undefined): string {
  return PANEL_PLANS.find((item) => item.value === plan)?.label ?? "Ilimitado";
}

export function formatPlanUsage(plan: string | null | undefined, active: number): string {
  const limit = planLimit(plan);
  if (limit == null) return `${active} / Ilimitado`;
  return `${active} / ${limit}`;
}
