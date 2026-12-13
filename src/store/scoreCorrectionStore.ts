import { create } from "zustand";

export type CorrectionDetails = { correction_name: string; correction_reason: string };
type Request = { id: number; resolve: (details: CorrectionDetails | null) => void };
let nextRequestId = 0;
type State = {
  requests: Request[];
  finish: (details: CorrectionDetails | null) => void;
};

export const useScoreCorrectionStore = create<State>((set, get) => ({
  requests: [],
  finish: (details) => {
    const [request, ...remaining] = get().requests;
    set({ requests: remaining });
    request?.resolve(details);
  },
}));

export function requestScoreCorrection(): Promise<CorrectionDetails | null> {
  return new Promise((resolve) => {
    useScoreCorrectionStore.setState((state) => ({
      requests: [...state.requests, { id: ++nextRequestId, resolve }],
    }));
  });
}
