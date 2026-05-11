import type { NormalizedResponse } from "../../../libs/types/src/index.js";

export function ok(data: unknown, hints: string[] = []): NormalizedResponse {
  return {
    status: "ok",
    data,
    errors: [],
    hints
  };
}

export function fail(message: string, hints: string[] = []): NormalizedResponse {
  return {
    status: "error",
    errors: [message],
    hints
  };
}
