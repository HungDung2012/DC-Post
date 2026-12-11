import axios from "axios";
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
export function applyFieldErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
) {
  if (!axios.isAxiosError(error)) return;
  const errors: unknown = error.response?.data?.fieldErrors;
  if (!errors || typeof errors !== "object") return;
  for (const field of fields) {
    const message = (errors as Record<string, unknown>)[field];
    if (typeof message === "string")
      setError(field, { type: "server", message });
  }
}
