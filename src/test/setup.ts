import { afterEach, beforeEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";
import toast from "react-hot-toast";
import { useScoreSheetStore } from "../store/primary_stores/scoreSheetStore";
import { useTeamStore } from "../store/primary_stores/teamStore";
import { useAuthStore } from "../store/primary_stores/authStore";
import { useScoreCorrectionStore } from "../store/scoreCorrectionStore";

// jsdom has no matchMedia; the toast messages need it.
window.matchMedia = (query) =>
  ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }) as unknown as MediaQueryList;

// Pages log the failures these tests cause on purpose.
beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  toast.remove();
  useScoreCorrectionStore.getState().cancel();
  useScoreSheetStore.setState(useScoreSheetStore.getInitialState(), true);
  useTeamStore.setState(useTeamStore.getInitialState(), true);
  useAuthStore.setState(useAuthStore.getInitialState(), true);
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});
