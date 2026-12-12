"use client";

import { useSearchParams } from "next/navigation";
import { EvacuationCalculator } from "./EvacuationCalculator";
import { LightWellCalculator } from "./LightWellCalculator";
import { RampCalculator } from "./RampCalculator";
import { StairCalculator } from "./StairCalculator";
import { SeismicCalculator } from "./SeismicCalculator";
import { A090_LEGAL_NOTE } from "@/data/norms/a090";
import { A040_LEGAL_NOTE, MINEDU208_LEGAL_NOTE } from "@/data/norms/education";
import { NTS113_LEGAL_NOTE } from "@/data/norms/nts113";
import { RNE_WARNING, type RneTool } from "@/lib/calculators/types";
import { HealthNts113Calculator } from "./HealthNts113Calculator";
import { CommunalA090Calculator } from "./CommunalA090Calculator";
import { EducationCalculator } from "./EducationCalculator";
import { WaterCalculator } from "./WaterCalculator";
import { InstallationsCalculator } from "./installations/InstallationsCalculator";
import { DosageCalculator } from "./dosage/DosageCalculator";
import { DOSAGE_REFERENCE_NOTE } from "@/lib/calculators/dosage";

import { MaterialsCalculator } from "./materials/MaterialsCalculator";

import { FieldTools } from "./tools/FieldTools";

import { CabidaCalculator } from "./CabidaCalculator";

import { RneExtraCalculators } from "./RneExtraCalculators";
import { CalculatorTabContext } from "./CalculatorTabContext";

import { FIELD_EXTRA_TOOLS } from "@/lib/calculators/field-extra";
import { FieldExtraCalculators } from "./tools/FieldExtraCalculators";
import { normalizeTab } from "@/lib/calculators/picker";
import { CalculatorPicker } from "./CalculatorPicker";

export function CalculatorWorkspace() {
  const searchParams = useSearchParams();
  const activeTab = normalizeTab(searchParams.get("tab"));
  const fieldExtraTool = FIELD_EXTRA_TOOLS.find(({ id }) => id === activeTab);

  return (
    <div className="calculators-page">
      <header className="page-intro">
        <div className="eyebrow">Herramientas / RNE</div>
        <div className="page-heading-row">
          <div>
            <h1 className="page-title">Cotas para decidir</h1>
            <p className="lead">
              Resultados referenciales para anteproyecto, revisión y coordinación de obra.
            </p>
          </div>
        </div>
      </header>
      <CalculatorPicker activeTab={activeTab} params={searchParams.toString()} />
      <CalculatorTabContext value={activeTab}>
        {(["aforo", "sanitarios", "luz", "parking"] as string[]).includes(activeTab) && (
          <RneExtraCalculators key={activeTab} tool={activeTab as RneTool} />
        )}
        {fieldExtraTool && <FieldExtraCalculators tool={fieldExtraTool.id} />}
        {activeTab === "cabida" && <CabidaCalculator />}
        {activeTab === "utilidades" && <FieldTools />}
        {activeTab === "materiales" && <MaterialsCalculator />}
        {activeTab === "escaleras" && <StairCalculator />}
        {activeTab === "rampas" && <RampCalculator />}
        {activeTab === "agua" && <WaterCalculator />}
        {activeTab === "instalaciones" && <InstallationsCalculator />}
        {activeTab === "dosificacion" && <DosageCalculator />}
        {activeTab === "sismico" && <SeismicCalculator />}
        {activeTab === "pozos" && <LightWellCalculator />}
        {activeTab === "evacuacion" && <EvacuationCalculator />}
        {activeTab === "salud-nts113" && <HealthNts113Calculator />}
        {activeTab === "comunales-a090" && <CommunalA090Calculator />}
        {activeTab === "educacion" && <EducationCalculator />}
      </CalculatorTabContext>
      <footer className="calculator-footnote">
        <p>{activeTab === "dosificacion" ? DOSAGE_REFERENCE_NOTE : RNE_WARNING}</p>
        {activeTab === "salud-nts113" && <p>{NTS113_LEGAL_NOTE}</p>}
        {activeTab === "comunales-a090" && <p>{A090_LEGAL_NOTE}</p>}
        {activeTab === "educacion" && (
          <p>
            {A040_LEGAL_NOTE} {MINEDU208_LEGAL_NOTE}
          </p>
        )}
      </footer>
    </div>
  );
}
