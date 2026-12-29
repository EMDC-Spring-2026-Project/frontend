import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import ChampionshipScore from "./ChampionshipScore";
import ChampionshipScoreBreakdownTableGeneralPenalties from "../components/Tables/ChampionshipScoreBreakdownTableGeneralPenalties";
import GeneralPenalties from "./GeneralPenalties";
import MultiTeamPenaltyTable from "../components/Tables/MultiTeamPenaltyTable";
import ScoreBreakdownTableGeneralPenalties from "../components/Tables/ScoreBreakdownTableGeneralPenalties";
import { activeGeneralPenalties } from "../data/generalPenaltiesQuestions";
import { useScoreSheetStore } from "../store/primary_stores/scoreSheetStore";
import { JUDGE_ID, startFakeServer, type FakeServer } from "../test/fakeServer";
import { renderPage } from "../test/renderPage";

const TEAM = 1;
const LABEL = /Extra Electronic Steps/;

let server: FakeServer;
let user: UserEvent;

beforeEach(() => {
  server = startFakeServer();
  user = userEvent.setup();
});

/** The + button in the box holding the penalty's name. */
const plusButton = async () => {
  let box = (await screen.findByText(LABEL)).parentElement!;
  while (!within(box).queryByRole("button", { name: "+" })) box = box.parentElement!;
  return within(box).getAllByRole("button", { name: "+" })[0];
};

describe("extra electronic steps penalty", () => {
  it("is saved in field 8 of a general penalty sheet, 10 points a step", async () => {
    const sheet = server.addSheet(TEAM, 5, { field7: -10, field8: -10 });
    renderPage(<GeneralPenalties />, JUDGE_ID, TEAM);
    await user.click(await screen.findByText("Machine Specification Penalties"));
    await user.click(await plusButton());
    await user.click(screen.getByRole("button", { name: "Save" }));

    await screen.findByText("Scoresheet saved as draft!");
    expect(sheet).toMatchObject({ field7: 10, field8: 20 });
  });

  it("is saved in field 43 of a championship sheet, leaving run penalties alone", async () => {
    const sheet = server.addSheet(TEAM, 7, { field25: -20, field26: -3, field43: -10 });
    renderPage(<ChampionshipScore />, JUDGE_ID, TEAM);
    // The section title comes before the table title inside it.
    await user.click((await screen.findAllByText("General Penalties"))[0]);
    await user.click(await plusButton());
    await user.click(screen.getByRole("button", { name: /^Save/ }));

    await screen.findByText("Scoresheet saved as draft!");
    expect(sheet).toMatchObject({ field25: 20, field26: 3, field43: 20 });
  });

  it("is saved for the right team on the multi-team page", async () => {
    const rocket = server.addSheet(TEAM, 5);
    const comet = server.addSheet(2, 5);
    useScoreSheetStore.getState().fetchMultiTeamPenalties(JUDGE_ID, 3, 5);
    renderPage(
      <MultiTeamPenaltyTable
        sheetType={5}
        title="General Penalties"
        teams={[]}
        penalties={activeGeneralPenalties}
        judgeId={JUDGE_ID}
        contestId={3}
      />,
      JUDGE_ID,
      TEAM
    );
    await user.click(await screen.findByRole("button", { name: "Expand Categories" }));
    await user.click(
      await screen.findByRole("button", { name: /^Add one for Rocket: Extra Electronic Steps/ })
    );
    await user.click(screen.getByRole("button", { name: "Save All" }));

    await screen.findByText("Scores saved successfully!");
    expect(rocket.field8).toBe(-10);
    expect(Math.abs(Number(comet.field8))).toBe(0);
  });

  it.each([
    ["general", ScoreBreakdownTableGeneralPenalties, { 5: { 8: [-20] } }],
    ["championship", ChampionshipScoreBreakdownTableGeneralPenalties, { 7: { field26: [-3], field43: [-20] } }],
  ])("shows in the %s score breakdown", (_name, Breakdown, breakdown) => {
    useScoreSheetStore.setState({ scoreSheetBreakdown: breakdown as any });
    render(<Breakdown />);
    const cells = within(screen.getByText(LABEL).closest("tr")!).getAllByRole("cell");
    expect(cells.at(-1)?.textContent).toBe("20");
  });
});
