"use client";

import { useEffect } from "react";
import { startOnlineSync } from "@/lib/offline/sync";
import { startUpdateWatcher } from "@/lib/updates/update-manager";

export function AppBootstrap() {
  useEffect(() => {
    startUpdateWatcher();
    return startOnlineSync();
  }, []);

  return null;
}
