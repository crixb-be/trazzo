import { isVerifiedSource } from "@/data/rne/verification";
import { Badge } from "./Badge";

export function VerificationBadge({
  source,
  hideVerified = false,
}: {
  source: { verified_at?: string | null; source_resolution?: string | null };
  hideVerified?: boolean;
}) {
  if (isVerifiedSource(source)) {
    return hideVerified ? null : <Badge variant="ok">Verificado</Badge>;
  }
  return <Badge variant="por-verificar">Por verificar</Badge>;
}
