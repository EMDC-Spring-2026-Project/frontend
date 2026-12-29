// ==============================
// Store: ScoreSheet Store
// Comprehensive scoresheet management with caching, multi-team operations, and breakdown handling.
// Manages individual and bulk scoresheet operations with performance optimizations.
// ==============================

// ==============================
// Core Dependencies
// ==============================
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

// ==============================
// API & Notifications
// ==============================
import { api } from "../../lib/api";
import { isAxiosError } from "axios";
import { createScorePoster, scoreEditErrorMessage } from "../../lib/scoreEdit";
import { CorrectionCancelledError } from "../scoreCorrectionStore";
import toast from "react-hot-toast";

// ==============================
// Types
// ==============================
import { ScoreSheet, ScoreSheetDetails } from "../../types";

type BulkLoad = { key: string; state: "loading" | "ready" | "error"; sheets?: ScoreSheet[] };
export const bulkScoreKey = (teamIds: number[], judgeId: number, sheetType: number) =>
  JSON.stringify([judgeId, sheetType, teamIds]);
export const bulkPenaltyKey = (judgeId: number, contestId: number, sheetType: number) =>
  JSON.stringify([judgeId, sheetType, contestId]);

// ==============================
// Types & Interfaces
// ==============================

interface ScoreSheetState {
  // Scoresheet data
  scoreSheet: ScoreSheet | null;
  createdScoreSheets: ScoreSheet[]; // Array to store created score sheets
  multipleScoreSheets: ScoreSheet[] | null;
  bulkLoad: BulkLoad | null;
  bulkWritePending: boolean;

  // Loading and error states
  isLoadingScoreSheet: boolean;
  scoreSheetError: string | null;

  // Breakdown data and caching
  scoreSheetBreakdown: ScoreSheetDetails;
  scoreSheetBreakdownByTeam?: { [teamId: number]: ScoreSheetDetails };
  scoreBreakdownCacheTsByTeam?: { [teamId: number]: number };

  // Individual scoresheet operations
  fetchScoreSheetById: (scoresId: number) => Promise<void>;
  createScoreSheet: (data: Partial<ScoreSheet>) => Promise<void>;
  editScoreSheet: (data: Partial<ScoreSheet>) => Promise<void>;
  updateScores: (data: Partial<ScoreSheet>) => Promise<void>;
  submitScoreSheet: (data: Partial<ScoreSheet>) => Promise<void>;
  editScoreSheetField: (id: number, field: string | number, newValue: any) => Promise<void>;
  deleteScoreSheet: (scoresId: number) => Promise<void>;

  // Bulk operations
  createSheetsForTeamsInCluster: (
    judgeId: number,
    clusterId: number,
    penalties: boolean,
    presentation: boolean,
    journal: boolean,
    mdo: boolean
  ) => Promise<void>;
  fetchMultipleScoreSheets: (teamIds: number[], judgeId: number, sheetType: number) => Promise<void>;
  updateMultipleScores: (scoreSheets: Partial<ScoreSheet>[]) => Promise<void>;
  submitMultipleScoreSheets: (scoreSheets: Partial<ScoreSheet>[]) => Promise<void>;
  fetchMultiTeamPenalties: (judgeId: number, contestId: number, sheetType: number) => Promise<void>;

  // Breakdown and caching operations
  getScoreSheetBreakdown: (teamId: number) => Promise<void>;
  clearScoreBreakdown: () => void;

  // Utility functions
  clearScoreSheet: () => void;
  setScoreSheet: (scoreSheet: ScoreSheet) => void;
}

// Only a server-confirmed, unchanged submission can be skipped. The form may
// contain newer scores, comments or penalties after a partial failure.
function alreadySubmitted(sheet: ScoreSheet | undefined, update: Partial<ScoreSheet>) {
  if (!sheet?.isSubmitted) return false;
  return (Object.keys(update) as (keyof ScoreSheet)[]).every((key) =>
    !key.startsWith("field") || update[key] === undefined || update[key] === sheet[key]
  );
}

async function writeGroup(
  get: () => ScoreSheetState,
  set: (patch: Partial<ScoreSheetState>) => void,
  updates: Partial<ScoreSheet>[],
  submit: boolean
) {
  const { bulkLoad, multipleScoreSheets, bulkWritePending } = get();
  if (bulkWritePending) throw new Error("A group save or submission is already in progress.");

  const byId = new Map(multipleScoreSheets?.map(sheet => [sheet.id, sheet]));
  const pending = submit
    ? updates.filter(update => update.id === undefined || !alreadySubmitted(byId.get(update.id), update))
    : updates;
  if (!pending.length) return;

  set({ bulkWritePending: true, isLoadingScoreSheet: true });
  try {
    const post = createScorePoster();
    const results = await Promise.allSettled(
      pending.map(sheet => post(
        submit ? "/api/scoreSheet/edit/" : "/api/scoreSheet/edit/updateScores/",
        submit ? { ...sheet, isSubmitted: true } : sheet,
        { timeout: 20000 }
      ))
    );
    if (get().bulkLoad !== bulkLoad) throw new Error("The loaded group changed.");

    // Inputs and drafts stay in the form. Failed edits must never become the
    // comparison baseline, even if a previous version was already submitted.
    const confirmed = new Map<number, Partial<ScoreSheet>>();
    pending.forEach((sheet, i) => {
      if (results[i].status === "fulfilled" && sheet.id !== undefined) {
        confirmed.set(sheet.id, submit ? { ...sheet, isSubmitted: true } : sheet);
      }
    });
    if (multipleScoreSheets && confirmed.size) {
      set({
        multipleScoreSheets: multipleScoreSheets.map(sheet => {
          const sent = confirmed.get(sheet.id);
          return sent ? { ...sheet, ...sent } : sheet;
        }),
      });
    }

    const failed = pending.length - confirmed.size;
    if (failed) {
      const action = submit ? "submit" : "save";
      const errors = results.flatMap(result => result.status === "rejected" ? [result.reason] : []);
      const cancelled = errors.some(error => error instanceof CorrectionCancelledError);
      const message = confirmed.size
        ? `${confirmed.size} of ${pending.length} scoresheets were ${submit ? "submitted" : "saved"}, ${failed} ${cancelled ? "were not because the correction was cancelled." : "failed. Please try again."}`
        : scoreEditErrorMessage(errors[0], `Failed to ${action} scoresheets. Please try again.`);
      set({ scoreSheetError: message });
      toast.error(message);
      throw new Error(message);
    }
    set({ scoreSheetError: null });
    if (submit) toast.success(`${pending.length} scoresheets submitted successfully!`);
  } finally {
    set({ bulkWritePending: false, isLoadingScoreSheet: false });
  }
}

export const useScoreSheetStore = create<ScoreSheetState>()(
  persist(
    (set, get) => ({
      scoreSheet: null,
      createdScoreSheets: [],
      isLoadingScoreSheet: false,
      scoreSheetError: null,
      scoreSheetBreakdown: null,
      multipleScoreSheets: null,
      bulkLoad: null,
      bulkWritePending: false,
      scoreSheetBreakdownByTeam: {},
      scoreBreakdownCacheTsByTeam: {},

      clearScoreSheet: async () => {
        try {
          set({ scoreSheet: null });
          set({ scoreSheetError: null });
        } catch (scoreSheetError) {
          set({
            scoreSheetError: "Error clearing out score sheet in state",
          });
          throw new Error("Error clearing out score sheet in state");
        }
      },

      clearScoreBreakdown: async () => {
        try {
          set({ scoreSheetBreakdown: null });
          set({ scoreSheetError: null });
        } catch (scoreSheetError) {
          set({
            scoreSheetError:
              "Error clearing out score sheet breakdown in state",
          });
          throw new Error("Error clearing out score sheet breakdown in state");
        }
      },

      // Direct method to set scoresheet data (for optimized loading)
      setScoreSheet: (scoreSheet: ScoreSheet) => {
        set({ scoreSheet, scoreSheetError: null });
      },

      // Optimized submission method - no loading state for instant response
      submitScoreSheet: async (data: Partial<ScoreSheet>) => {
        try {
          const response = await createScorePoster()(`/api/scoreSheet/edit/`, data, { timeout: 20000 });
          
          set({ scoreSheet: response.data.edit_score_sheets });
          set({ scoreSheetError: null });
          
          // Show success toast based on sheet type
          const sheetTypeNames = {
            1: "Presentation",
            2: "Journal", 
            3: "Machine Design",
            4: "Run Penalties",
            5: "Other Penalties",
            6: "Redesign",
            7: "Championship"
          };
          
          const sheetTypeName = sheetTypeNames[data.sheetType as keyof typeof sheetTypeNames] || "Score Sheet";
          toast.success(`${sheetTypeName} scoresheet submitted successfully!`);
        } catch (scoreSheetError: any) {
          set({ scoreSheetError: "Failed to submit score sheet" });
          toast.error(scoreEditErrorMessage(scoreSheetError, "Failed to submit scoresheet. Please try again."));
          throw new Error("Failed to submit score sheet");
        }
      },

      // Fetch a score sheet by ID
      fetchScoreSheetById: async (scoresId: number) => {
        set({ isLoadingScoreSheet: true });
        try {
          const response = await api.get(`/api/scoreSheet/get/${scoresId}/`);
          set({ scoreSheet: response.data.ScoreSheet });
          set({ scoreSheetError: null });
        } catch (scoreSheetError: any) {
          set({ scoreSheetError: "Failed to fetch score sheet" });
          throw new Error("Failed to fetch score sheet");
        } finally {
          set({ isLoadingScoreSheet: false });
        }
      },

      getScoreSheetBreakdown: async (teamId: number) => {
        const now = Date.now();
        const cache = get().scoreSheetBreakdownByTeam || {};
        const cacheTs = get().scoreBreakdownCacheTsByTeam || {};
        const cached = cache[teamId];
        const cachedTs = cacheTs[teamId] || 0;
        const FRESH_MS = 30_000; // consider fresh for 30s

        // If we have fresh cache, use it immediately with no spinner
        if (cached && (now - cachedTs) < FRESH_MS) {
          set({ scoreSheetBreakdown: cached, scoreSheetError: null });
          return;
        }

        // If we have stale cache, show it immediately and refresh in background
        if (cached) {
          set({ scoreSheetBreakdown: cached, scoreSheetError: null });
        } else {
          set({ isLoadingScoreSheet: true });
        }

        try {
          const response = await api.get(`/api/scoreSheet/getDetails/${teamId}/`);
          const data = response.data as ScoreSheetDetails;
          set((state) => ({
            scoreSheetBreakdown: data,
            scoreSheetError: null,
            scoreSheetBreakdownByTeam: { ...(state.scoreSheetBreakdownByTeam || {}), [teamId]: data },
            scoreBreakdownCacheTsByTeam: { ...(state.scoreBreakdownCacheTsByTeam || {}), [teamId]: now },
          }));
        } catch (scoreSheetError: any) {
          set({ scoreSheetError: "Failed to fetch score sheet breakdown" });
          throw new Error("Failed to fetch score sheet breakdown");
        } finally {
          set({ isLoadingScoreSheet: false });
        }
      },

      // Create a new score sheet
      createScoreSheet: async (data: Partial<ScoreSheet>) => {
        set({ isLoadingScoreSheet: true });
        try {
          const response = await api.post(`/api/scoreSheet/create/`, data);
          set({ scoreSheet: response.data });
          set({ scoreSheetError: null });
        } catch (scoreSheetError: any) {
          set({ scoreSheetError: "Failed to create score sheet" });
          throw new Error("Failed to create score sheet");
        } finally {
          set({ isLoadingScoreSheet: false });
        }
      },

      // Edit a score sheet by providing new data
      editScoreSheet: async (data: Partial<ScoreSheet>) => {
        set({ isLoadingScoreSheet: true });
        try {
          const response = await createScorePoster()(`/api/scoreSheet/edit/`, data, { timeout: 20000 });
          set({ scoreSheet: response.data.edit_score_sheets });
          set({ scoreSheetError: null });
          
          // Show success toast based on sheet type
          const sheetTypeNames = {
            1: "Presentation",
            2: "Journal", 
            3: "Machine Design",
            4: "Run Penalties",
            5: "Other Penalties",
            6: "Redesign",
            7: "Championship"
          };
          
          const sheetTypeName = sheetTypeNames[data.sheetType as keyof typeof sheetTypeNames] || "Score Sheet";
          
          if (data.isSubmitted) {
            toast.success(`${sheetTypeName} scoresheet submitted successfully!`);
          } else {
            toast.success(`${sheetTypeName} scoresheet saved successfully!`);
          }
        } catch (scoreSheetError: any) {
          set({ scoreSheetError: "Failed to edit score sheet" });
          toast.error(scoreEditErrorMessage(scoreSheetError, "Failed to save scoresheet. Please try again."));
          throw new Error("Failed to edit score sheet");
        } finally {
          set({ isLoadingScoreSheet: false });
        }
      },

      // Update scores in the score sheet
      updateScores: async (data: Partial<ScoreSheet>) => {
        // Removed: set({ isLoadingScoreSheet: true });
        try {
          const response = await createScorePoster()(
            `/api/scoreSheet/edit/updateScores/`,
            data,
            { timeout: 20000 }
          );
          set({ scoreSheet: response.data.updated_sheet });
          set({ scoreSheetError: null });

          // Show success toast for draft save
          toast.success("Scoresheet saved as draft!");
        } catch (scoreSheetError: any) {
          set({ scoreSheetError: "Failed to update score sheet" });
          toast.error(scoreEditErrorMessage(scoreSheetError, "Failed to save scoresheet. Please try again."));
          throw new Error("Failed to update score sheet");
        }
        // Removed: set({ isLoadingScoreSheet: false });
      },

      // Edit a specific field in the score sheet
      editScoreSheetField: async (
        id: number,
        field: string | number,
        newValue: any
      ) => {
        set({ isLoadingScoreSheet: true });
        try {
          const response = await createScorePoster()(
            `/api/scoreSheet/edit/editField/`,
            { id, field, new_value: newValue },
            { timeout: 20000 }
          );
          set({ scoreSheet: response.data.score_sheet });
          set({ scoreSheetError: null });
        } catch (scoreSheetError: any) {
          set({ scoreSheetError: "Failed to edit score sheet field" });
          toast.error(scoreEditErrorMessage(
            scoreSheetError,
            "Couldn't change this scoresheet. Please try again.",
            "Couldn't reach the server. Check your connection, then try again."
          ));
          throw new Error("Failed to edit score sheet field");
        } finally {
          set({ isLoadingScoreSheet: false });
        }
      },

      // Delete a score sheet by ID
      deleteScoreSheet: async (scoresId: number) => {
        set({ isLoadingScoreSheet: true });
        try {
          await api.delete(`/api/scoreSheet/delete/${scoresId}/`);
          set({ scoreSheet: null });
        } catch (scoreSheetError: any) {
          set({ scoreSheetError: "Failed to delete score sheet" });
          throw new Error("Failed to delete score sheet");
        } finally {
          set({ isLoadingScoreSheet: false });
        }
      },

      // Create score sheets for all teams in a cluster
      createSheetsForTeamsInCluster: async (
        judgeId: number,
        clusterId: number,
        penalties: boolean,
        presentation: boolean,
        journal: boolean,
        mdo: boolean
      ) => {
        set({ isLoadingScoreSheet: true });
        try {
          await api.post(
            `/api/scoreSheet/createForCluster/`,
            { judgeId, clusterId, penalties, presentation, journal, mdo }
          );
          set({ scoreSheetError: null });
        } catch (scoreSheetError: any) {
          set({
            scoreSheetError:
              "Failed to create score sheets for teams in cluster",
          });
          throw new Error("Failed to create score sheets for teams in cluster");
        } finally {
          set({ isLoadingScoreSheet: false });
        }
      },

      // New methods for multiple score sheets
      // Fetch score sheets for multiple teams
      fetchMultipleScoreSheets: async (teamIds: number[], judgeId: number, sheetType: number) => {
        const load: BulkLoad = { key: bulkScoreKey(teamIds, judgeId, sheetType), state: "loading" };
        set({ bulkLoad: load, multipleScoreSheets: null });
        try {
          // First get the score sheet IDs for each team
          const sheetsPromises = teamIds.map(async (teamId) => {
            try {
              // Fetch score sheet data
              const mapResponse = await api.get(`/api/mapping/scoreSheet/getByTeamJudge/${sheetType}/${judgeId}/${teamId}/`);
          
              const scoreSheetId = mapResponse.data.ScoreSheet?.id;

          
              if (scoreSheetId) {
                return {
                  ...mapResponse.data.ScoreSheet,
                  teamId,
                  judgeId,
                  sheetType,
                };
              }
              return null;
            } catch (error) {
              if (isAxiosError(error) && error.response?.status === 404) return null;
              throw error;
            }
          });
          
          const results = await Promise.all(sheetsPromises);
          
          const validSheets = results.filter((sheet): sheet is ScoreSheet => sheet !== null);
          if (get().bulkLoad === load) set({
            multipleScoreSheets: validSheets,
            bulkLoad: { ...load, state: "ready", sheets: validSheets },
          });
        } catch (error) {
          if (get().bulkLoad === load) set({ bulkLoad: { ...load, state: "error" } });
          throw error;
        }
      },
      
      updateMultipleScores: (sheets) => writeGroup(get, set, sheets, false),
      submitMultipleScoreSheets: (sheets) => writeGroup(get, set, sheets, true),

      fetchMultiTeamPenalties: async (judgeId: number, contestId: number, sheetType: number) => {
        const load: BulkLoad = { key: bulkPenaltyKey(judgeId, contestId, sheetType), state: "loading" };
        set({ bulkLoad: load, multipleScoreSheets: null });
        try {
          // Choose the right endpoint based on sheet type
          const endpoint = sheetType === 4 
            ? `/api/scoreSheet/multiTeamRunPenalties/${judgeId}/${contestId}/`
            : `/api/scoreSheet/multiTeamGeneralPenalties/${judgeId}/${contestId}/`;
          
          const response = await api.get(endpoint);

          const sheets = (response.data?.teams ?? []).map((team: any) => ({
              ...team.scoresheet,
              teamId: team.team_id,
              teamName: team.team_name,
            }));
          if (get().bulkLoad === load) set({
            multipleScoreSheets: sheets,
            bulkLoad: { ...load, state: "ready", sheets },
          });
        } catch (error) {
          if (get().bulkLoad === load) set({ bulkLoad: { ...load, state: "error" } });
          throw error;
        }
      }
    }),

    
    {
      name: "score-sheet-storage",
      partialize: ({ bulkLoad, multipleScoreSheets, bulkWritePending, ...state }) => state,
      storage: createJSONStorage(() => sessionStorage),
    }
  )


);
