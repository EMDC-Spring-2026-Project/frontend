import { isAxiosError, type AxiosRequestConfig } from "axios";
import { api } from "./api";
import { isConnectionError } from "./connection";
import {
  CorrectionCancelledError,
  useScoreCorrectionStore,
  type CorrectionDetails,
} from "../store/scoreCorrectionStore";

function needsCorrectionDetails(error: unknown): boolean {
  return (
    isAxiosError(error) &&
    error.response?.status === 400 &&
    error.response.data?.correction_required === true
  );
}

/**
 * Returns a function that posts score changes. Once a contest is closed the
 * server only accepts a change with the name of the person making it and a
 * reason, so when it asks for those, this shows the correction form and sends
 * the change again. Changes sent through the same poster (e.g. a group save)
 * share one form.
 */
export function createScorePoster() {
  let details: Promise<CorrectionDetails> | null = null;

  return async (url: string, data: object, config?: AxiosRequestConfig) => {
    try {
      return await api.post(url, data, config);
    } catch (error) {
      if (!needsCorrectionDetails(error)) throw error;
      details ??= useScoreCorrectionStore.getState().ask();
      const { name, reason } = await details;
      return api.post(
        url,
        { ...data, correction_name: name, correction_reason: reason },
        config
      );
    }
  };
}

export const SCORES_KEPT_MESSAGE =
  "Couldn't reach the server. Your scores are kept on this device. Check your connection, then try again.";

/** The message to show when a score change fails. */
export function scoreEditErrorMessage(
  error: unknown,
  fallback: string,
  connectionMessage = SCORES_KEPT_MESSAGE
): string {
  if (error instanceof CorrectionCancelledError) {
    return "Correction cancelled. Your changes were not saved.";
  }
  // 409 means scoring is locked, so "try again" would be wrong.
  if (isAxiosError(error) && error.response?.status === 409) {
    const detail = error.response.data?.detail;
    if (typeof detail === "string") return detail;
  }
  if (isConnectionError(error)) return connectionMessage;
  return fallback;
}
