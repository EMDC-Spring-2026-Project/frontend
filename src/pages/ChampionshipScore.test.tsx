import { beforeEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import ChampionshipScore from "./ChampionshipScore";
import { JUDGE_ID, startFakeServer, type FakeServer } from "../test/fakeServer";
import { renderPage } from "../test/renderPage";

const TEAM = 1;
const CHAMPIONSHIP = 7;
const scoreFields = [1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 16, 17].map((n) => `field${n}`);
const sheetWith = (value: number | null) =>
  Object.fromEntries(scoreFields.map((field) => [field, value]));

let server: FakeServer;
let user: UserEvent;

beforeEach(() => {
  server = startFakeServer();
  user = userEvent.setup();
});

const submitButton = () => screen.findByRole("button", { name: "Submit Final Scores" });

const save = async () => {
  await user.click(await screen.findByRole("button", { name: /^Save/ }));
  await screen.findByText("Scoresheet saved as draft!");
};

describe("championship sheet", () => {
  it("keeps blank scores blank when saved, so the sheet can't be submitted yet", async () => {
    const sheet = server.addSheet(TEAM, CHAMPIONSHIP, { ...sheetWith(null), field1: 3, field2: 0 });
    renderPage(<ChampionshipScore />, JUDGE_ID, TEAM);
    await save();

    expect(sheet).toMatchObject({ ...sheetWith(null), field1: 3, field2: 0 });
    expect(await submitButton()).toHaveProperty("disabled", true);
  });

  it("submits every score of a finished sheet, zero included", async () => {
    const scores = { ...sheetWith(4), field2: 0 };
    const sheet = server.addSheet(TEAM, CHAMPIONSHIP, scores);
    renderPage(<ChampionshipScore />, JUDGE_ID, TEAM);
    await user.click(await submitButton());
    await user.click(await screen.findByRole("button", { name: "Yes" }));

    await screen.findByText("Dashboard");
    expect(server.posts.at(-1)?.body).toMatchObject(scores);
    expect(sheet.isSubmitted).toBe(true);
  });
});
