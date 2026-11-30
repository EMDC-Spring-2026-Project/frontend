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
import toast from "react-hot-toast";

// ==============================
// Types
// ==============================
import { ScoreSheet, ScoreSheetDetails } from "../../types";

type BulkLoad = { key: string; state: "loading" | "ready" | "error"; sheets?: ScoreSheet[] };

type CorrectionDetails = {
  correction_name: string;
  correction_reason: string;
};

function correctionDetails(): CorrectionDetails | null {
  const previousName = sessionStorage.getItem("score-correction-name") || "";
  const name = window.prompt(
    "Closed results can only be corrected by an authorized official. Enter your full name for the audit record:",
    previousName
  )?.trim();
  if (!name) return null;
  const reason = window.prompt(
    "Explain why this score correction is needed. This will be saved in the audit record:"
  )?.trim();
  if (!reason) return null;
  sessionStorage.setItem("score-correction-name", name);
  return { correction_name: name, correction_reason: reason };
}

function correctionIsRequired(error: unknown): boolean {
  return isAxiosError(error) && error.response?.data?.correction_required === true;
}

async function postScoreChange(
  url: string,
  data: Record<string, unknown>,
  config?: { timeout?: number }
) {
  try {
    return await api.post(url, data, config);
  } catch (error) {
    if (!correctionIsRequired(error)) throw error;
    const details = correctionDetails();
    if (!details) throw new Error("Score correction cancelled.");
    return api.post(url, { ...data, ...details }, config);
  }
}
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
          const response = await postScoreChange(
            `/api/scoreSheet/edit/`,
            data as Record<string, unknown>,
            { timeout: 20000 }
          );
          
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
          toast.error("Failed to submit scoresheet. Please try again.");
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
          const response = await postScoreChange(
            `/api/scoreSheet/edit/`,
            data as Record<string, unknown>
          );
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
          toast.error("Failed to save scoresheet. Please try again.");
          throw new Error("Failed to edit score sheet");
        } finally {
          set({ isLoadingScoreSheet: false });
        }
      },

      // Update scores in the score sheet
      updateScores: async (data: Partial<ScoreSheet>) => {
        // Removed: set({ isLoadingScoreSheet: true });
        try {
          const response = await postScoreChange(
            `/api/scoreSheet/edit/updateScores/`,
            data as Record<string, unknown>
          );
          set({ scoreSheet: response.data.updated_sheet });
          set({ scoreSheetError: null });

          // Show success toast for draft save
          toast.success("Scoresheet saved as draft!");
        } catch (scoreSheetError: any) {
          set({ scoreSheetError: "Failed to update score sheet" });
          toast.error("Failed to save scoresheet. Please try again.");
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
          const response = await postScoreChange(
            `/api/scoreSheet/edit/editField/`,
            { id, field, new_value: newValue }
          );
          set({ scoreSheet: response.data.score_sheet });
          set({ scoreSheetError: null });
        } catch (scoreSheetError: any) {
          set({ scoreSheetError: "Failed to edit score sheet field" });
          throw new Error("Failed to edit score sheet field");
        } finally {
          set({ isLoadingScoreSheet: false });
        }
      },

      // Delete a score sheet by ID
      deleteScoreSheet: async (scoresId: number) => {
        set({ isLoadingScoreSheet: true });
        try {
          try {
            await api.delete(`/api/scoreSheet/delete/${scoresId}/`);
          } catch (error) {
            if (!correctionIsRequired(error)) throw error;
            const details = correctionDetails();
            if (!details) throw new Error("Score correction cancelled.");
            await api.delete(`/api/scoreSheet/delete/${scoresId}/`, {
              data: details,
            });
          }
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
      
      // Update scores for multiple score sheets - optimized for instant updates
      updateMultipleScores: async (scoreSheets: Partial<ScoreSheet>[]) => {
        // Optimistically update local state first for instant UI feedback
        const currentSheets = get().multipleScoreSheets;
        if (currentSheets) {
          const updatedSheets = currentSheets.map(sheet => {
            const update = scoreSheets.find(s => s.id === sheet.id);
            if (update) {
              return { ...sheet, ...update };
            }
            return sheet;
          });
          set({ multipleScoreSheets: updatedSheets });
        }
        
        // Then update in background (non-blocking)
        try {
          const updatePromises = scoreSheets.map(sheet => 
            api.post(`/api/scoreSheet/edit/updateScores/`, sheet)
          );
          
          await Promise.all(updatePromises);
          
          set({ scoreSheetError: null });
        } catch (error) {
          // Revert optimistic update on error
          if (currentSheets) {
            set({ multipleScoreSheets: currentSheets });
          }
          set({ scoreSheetError: "Failed to update multiple score sheets" });
          console.error("Failed to update multiple score sheets:", error);
          throw error;
        }
      },
      
      // Submit multiple score sheets (mark as submitted). Each team is sent
      // separately; only the ones the server confirms are marked submitted.
      submitMultipleScoreSheets: async (scoreSheets: Partial<ScoreSheet>[]) => {
        set({ isLoadingScoreSheet: true });
        try {
          const results = await Promise.allSettled(
            scoreSheets.map((sheet) =>
              api.post(
                `/api/scoreSheet/edit/`,
                { ...sheet, isSubmitted: true },
                { timeout: 20000 }
              )
            )
          );
          const submittedIds = new Set(
            scoreSheets
              .filter((_, index) => results[index].status === "fulfilled")
              .map((sheet) => sheet.id)
          );

          // Keep what the judge entered for every team, but only mark the
          // confirmed ones as submitted.
          const currentSheets = get().multipleScoreSheets;
          if (currentSheets) {
            set({
              multipleScoreSheets: currentSheets.map((sheet) => {
                const update = scoreSheets.find((s) => s.id === sheet.id);
                if (!update) return sheet;
                return { ...sheet, ...update, isSubmitted: submittedIds.has(sheet.id) };
              }),
            });
          }

          const failed = scoreSheets.length - submittedIds.size;
          if (failed === 0) {
            set({ scoreSheetError: null });
            toast.success(`${scoreSheets.length} scoresheets submitted successfully!`);
            return;
          }

          set({ scoreSheetError: "Failed to submit multiple score sheets" });
          toast.error(
            submittedIds.size === 0
              ? "Failed to submit scoresheets. Please try again."
              : `${submittedIds.size} of ${scoreSheets.length} scoresheets were submitted, ${failed} failed. Please try again.`
          );
          throw new Error(`${failed} of ${scoreSheets.length} scoresheets failed to submit`);
        } finally {
          set({ isLoadingScoreSheet: false });
        }
      },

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
      partialize: ({ bulkLoad, multipleScoreSheets, ...state }) => state,
      storage: createJSONStorage(() => sessionStorage),
    }
  )


);
