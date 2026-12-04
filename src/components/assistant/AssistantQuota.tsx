import type { Plan } from "@/lib/plans/plans";

export function AssistantQuota({ limits, plan }: { limits: Record<Plan, number>; plan: Plan }) {
  const limit = limits[plan];
  return (
    <p className="assistant-quota muted small">
      {limit} {limit === 1 ? "consulta" : "consultas"} al día · se renueva a medianoche (hora de
      Perú)
    </p>
  );
}
