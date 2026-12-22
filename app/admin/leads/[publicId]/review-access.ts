// No write or synchronization endpoints in the read-only release.
import type { prepareAdminLeadFileUploads } from "@/lib/admin/leads";
type ReviewResult =
  | { error: string }
  | { signature: string; accepted: number; notice: string; failed: boolean };
function unavailable(): never {
  throw new Error("Пілот доступний лише для перегляду.");
}
export const checkOrSend: (...args: unknown[]) => Promise<ReviewResult> =
  unavailable;
export const pilotFile: (...args: unknown[]) => Promise<string | null> =
  unavailable;
export const preparePilotFile: (
  ...args: unknown[]
) => ReturnType<typeof prepareAdminLeadFileUploads> = unavailable;
export const completePilotFile: (...args: unknown[]) => Promise<void> =
  unavailable;
export const syncCardChat: (...args: unknown[]) => Promise<string> =
  unavailable;
