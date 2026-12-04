"use client";

import { useId } from "react";
import { Briefcase, BookOpen } from "@/components/ui/icons";
import { useDisplay } from "@/lib/ui/use-display";

const options = [
  { value: "estudiante", label: "Estudiante", icon: BookOpen },
  { value: "profesional", label: "Profesional", icon: Briefcase },
] as const;

export function UsageProfileSettings() {
  const id = useId();
  const { usageProfile, setUsageProfile } = useDisplay();

  return (
    <fieldset className="usage-profile" role="radiogroup" aria-labelledby={id + "-label"}>
      <legend id={id + "-label"}>¿Cómo usarás TRAZZO?</legend>
      <div className="usage-profile-options">
        {options.map(({ value, label, icon: Icon }) => (
          <label key={value}>
            <input
              type="radio"
              name={id}
              value={value}
              checked={usageProfile === value}
              onChange={() => setUsageProfile(value)}
            />
            <span>
              <Icon size={16} weight="duotone" aria-hidden="true" />
              {label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
