import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingState } from "@/components/ui";
import { StudioWorkspace } from "@/components/studio/StudioWorkspace";

export const metadata: Metadata = { title: "Estudio" };

export default function StudioPage() {
  return (
    <Suspense fallback={<LoadingState label="Cargando estudio…" />}>
      <StudioWorkspace />
    </Suspense>
  );
}
