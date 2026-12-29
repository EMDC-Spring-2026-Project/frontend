import { create } from "zustand";

export type CorrectionDetails = { name: string; reason: string };

/** Thrown when the user closes the correction form without filling it in. */
export class CorrectionCancelledError extends Error {
  constructor() {
    super("Score correction cancelled");
    this.name = "CorrectionCancelledError";
  }
}

type PendingRequest = {
  resolve: (details: CorrectionDetails) => void;
  reject: (error: Error) => void;
};

interface ScoreCorrectionState {
  pending: PendingRequest | null;
  /** Opens the correction form and waits for the user's answer. */
  ask: () => Promise<CorrectionDetails>;
  confirm: (details: CorrectionDetails) => void;
  cancel: () => void;
}

export const useScoreCorrectionStore = create<ScoreCorrectionState>()((set, get) => ({
  pending: null,
  ask: () =>
    new Promise<CorrectionDetails>((resolve, reject) => {
      get().cancel(); // only one form at a time
      set({ pending: { resolve, reject } });
    }),
  confirm: (details) => {
    const { pending } = get();
    set({ pending: null });
    pending?.resolve(details);
  },
  cancel: () => {
    const { pending } = get();
    set({ pending: null });
    pending?.reject(new CorrectionCancelledError());
  },
}));
