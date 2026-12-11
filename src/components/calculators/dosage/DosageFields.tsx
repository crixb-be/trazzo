import type { KeyboardEvent } from "react";
import { Chip, NumberField } from "@/components/ui";

interface Option<T> {
  value: T;
  label: string;
}

export function PillOptions<T extends string | number>({
  label,
  options,
  value,
  onChange,
  segmented = false,
}: {
  label: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (value: T) => void;
  segmented?: boolean;
}) {
  function onOptionKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = options.length - 1;
    let next: number;
    switch (event.key) {
      case "Home":
        next = 0;
        break;
      case "End":
        next = last;
        break;
      case "ArrowLeft":
      case "ArrowUp":
        next = index === 0 ? last : index - 1;
        break;
      case "ArrowRight":
      case "ArrowDown":
        next = index === last ? 0 : index + 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    onChange(options[next].value);
    event.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus();
  }

  return (
    <div className="dos-option-field">
      <span>{label}</span>
      <div
        className={segmented ? "segmented dos-segmented" : "dos-chips"}
        role="radiogroup"
        aria-label={label}
      >
        {options.map((option, index) => (
          <Chip
            key={option.value}
            role="radio"
            active={value === option.value}
            aria-checked={value === option.value}
            tabIndex={value === option.value ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => onOptionKey(event, index)}
          >
            {option.label}
          </Chip>
        ))}
      </div>
    </div>
  );
}

export const MORTAR_RATIO_OPTIONS = [
  { value: "1:4", label: "1:4" },
  { value: "1:5", label: "1:5" },
] as const;

const QUICK_WASTE = [0, 5, 7, 10] as const;

export function WasteField({
  value,
  onChange,
}: {
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <>
      <NumberField
        label="Desperdicio"
        unit="%"
        min={0}
        max={50}
        value={value}
        onValueChange={(percent) => onChange(percent ?? NaN)}
      />
      <div className="dos-chips" role="group" aria-label="Porcentajes rápidos de desperdicio">
        {QUICK_WASTE.map((percent) => (
          <Chip
            key={percent}
            active={value === percent}
            aria-pressed={value === percent}
            onClick={() => onChange(percent)}
          >
            {percent} %
          </Chip>
        ))}
      </div>
    </>
  );
}
