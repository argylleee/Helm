import type { HelmErrorData } from "./contracts.js";
export class HelmError extends Error {
  readonly data: HelmErrorData;
  constructor(
    code: HelmErrorData["code"],
    message: string,
    context: Partial<Omit<HelmErrorData, "code" | "message">> = {},
  ) {
    super(message);
    this.name = "HelmError";
    this.data = { code, message, retryable: false, ...context };
  }
}
export function safeError(error: unknown): HelmErrorData {
  return error instanceof HelmError
    ? error.data
    : {
        code: "InvalidInput",
        message: "Operation failed. See doctor for configuration diagnostics.",
        retryable: false,
      };
}
export function exitCode(error: HelmErrorData): number {
  if (error.code === "Cancelled") return 130;
  if (["RegistryVerificationFailed", "StorageError"].includes(error.code)) return 5;
  if (["InsufficientEvidence", "IncompatibleComparison"].includes(error.code)) return 4;
  if (
    [
      "ProviderUnavailable",
      "AuthenticationRequired",
      "ModelCatalogOnly",
      "ModelNotFound",
      "UnsupportedCapability",
      "NetworkDisabled",
    ].includes(error.code)
  )
    return 3;
  return error.code === "InvalidInput" ? 2 : 1;
}
