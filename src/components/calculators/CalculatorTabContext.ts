"use client";

import { createContext } from "react";
import type { CalculatorTab } from "@/lib/calculators/types";

export const CalculatorTabContext = createContext<CalculatorTab | null>(null);
