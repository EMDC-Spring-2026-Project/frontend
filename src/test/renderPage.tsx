import type { ReactElement } from "react";
import { render } from "@testing-library/react";
import { Toaster } from "react-hot-toast";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ScoreCorrectionModal from "../components/Modals/ScoreCorrectionModal";

/** Shows a scoring page for one team, opened from the judge's dashboard. */
export function renderPage(page: ReactElement, judgeId: number, teamId: number) {
  return render(
    <MemoryRouter initialEntries={["/dashboard", `/score/${judgeId}/${teamId}`]}>
      <Toaster />
      <ScoreCorrectionModal />
      <Routes>
        <Route path="/dashboard" element={<p>Dashboard</p>} />
        <Route path="/score/:judgeId/:teamId" element={page} />
      </Routes>
    </MemoryRouter>
  );
}
