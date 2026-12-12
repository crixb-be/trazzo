"use client";

import { useSyncExternalStore } from "react";
import { getServerSnapshot, getSnapshot, subscribe } from "./update-manager";

export function useAppUpdate() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
