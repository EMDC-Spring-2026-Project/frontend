import { beforeEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import GeneralPenalties from "./GeneralPenalties";
import RunPenalties from "./RunPenalties";
import { JUDGE_ID, startFakeServer, type FakeServer } from "../test/fakeServer";
import { renderPage } from "../test/renderPage";

const ROCKET = 1;
const COMET = 2;

let server: FakeServer;
let user: UserEvent;

beforeEach(() => {
  server = startFakeServer();
  user = userEvent.setup();
});

describe.each([
  ["General Penalties", GeneralPenalties, 5],
  ["Run Penalties", RunPenalties, 4],
])("%s", (_name, Page, sheetType) => {
  it("never shows or saves another team's sheet when the new one can't be loaded", async () => {
    const rocket = server.addSheet(ROCKET, sheetType, { field1: 0 });
    const comet = server.addSheet(COMET, sheetType, { field1: 0 });

    const first = renderPage(<Page />, JUDGE_ID, ROCKET);
    await screen.findByText(/Rocket/);
    await screen.findByRole("button", { name: /^Save/ });
    first.unmount();

    server.online = false;
    renderPage(<Page />, JUDGE_ID, COMET);
    await screen.findByText(/could not be loaded/);
    expect(screen.queryByText(/Rocket/)).toBeNull();
    expect(screen.queryByRole("button", { name: /^Save/ })).toBeNull();

    server.online = true;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText(/Comet/);
    await user.click(await screen.findByRole("button", { name: /^Save/ }));
    await screen.findByText("Scoresheet saved as draft!");

    expect(server.posts.map((post) => post.body.id)).toEqual([comet.id]);
    expect(rocket).toMatchObject({ field1: 0, isSubmitted: false });
  });
});

it("saves a ticked penalty as points", async () => {
  const sheet = server.addSheet(ROCKET, 5);
  renderPage(<GeneralPenalties />, JUDGE_ID, ROCKET);
  await user.click(await screen.findByText("Journal Penalties"));
  await user.click(await screen.findByRole("checkbox"));
  await user.click(screen.getByRole("button", { name: "Save" }));

  await screen.findByText("Scoresheet saved as draft!");
  expect(sheet.field1).toBe(5);
});
