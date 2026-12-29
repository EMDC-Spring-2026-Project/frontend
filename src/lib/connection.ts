import { isAxiosError } from "axios";

/** True when the server never answered: no connection, or it took too long. */
export function isConnectionError(error: unknown): boolean {
  return isAxiosError(error) && !error.response && error.code !== "ERR_CANCELED";
}
