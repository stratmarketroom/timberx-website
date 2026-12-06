"use client";

import { useEffect } from "react";
import { captureLeadAttribution } from "@/lib/lead-system/attribution";

export function AttributionCapture() {
  useEffect(() => {
    captureLeadAttribution();
  }, []);

  return null;
}
