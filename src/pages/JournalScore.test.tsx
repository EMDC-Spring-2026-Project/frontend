import { beforeEach, describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import JournalScore from "./JournalScore";
import { JUDGE_ID, startFakeServer, type FakeServer } from "../test/fakeServer";
import { renderPage } from "../test/renderPage";

const TEAM = 1;
const JOURNAL = 2;
const allScores = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`field${i + 1}`, 4]));

let server: FakeServer;
let user: UserEvent;

beforeEach(() => {
  server = startFakeServer();
  user = userEvent.setup();
});

const openPage = async () => {
  const view = renderPage(<JournalScore />, JUDGE_ID, TEAM);
  await screen.findByText("Rocket");
  await screen.findByRole("button", { name: "Save" });
  return view;
};

/** Opens the rows without a score and returns their score boxes. */
const openEmptyBoxes = async () => {
  await user.click(screen.getByRole("button", { name: "Expand Incomplete Rows" }));
  return screen.findAllByLabelText("Score");
};

const save = () => user.click(screen.getByRole("button", { name: "Save" }));

const submit = async () => {
  await user.click(screen.getByRole("button", { name: "Submit" }));
  await user.click(await screen.findByRole("button", { name: "Yes" }));
};

describe("entering scores", () => {
  it("saves what the judge typed, decimals and zero included", async () => {
    const sheet = server.addSheet(TEAM, JOURNAL);
    await openPage();
    const boxes = await openEmptyBoxes();
    await user.type(boxes[0], "4.5");
    await user.type(boxes[1], "0");
    await save();

    await screen.findByText("Scoresheet saved as draft!");
    expect(sheet).toMatchObject({ field1: 4.5, field2: 0, isSubmitted: false });
  });

  it("doesn't save a score that is too high", async () => {
    server.addSheet(TEAM, JOURNAL);
    await openPage();
    const [box] = await openEmptyBoxes();
    await user.type(box, "50");
    await screen.findByText("Highest score is 5");
    await save();

    await screen.findByText("Fix the scores marked in red before saving.");
    expect(server.posts).toEqual([]);
  });

  it("doesn't let anything be entered when the sheet can't be loaded", async () => {
    server.addSheet(TEAM, JOURNAL);
    server.online = false;
    renderPage(<JournalScore />, JUDGE_ID, TEAM);

    await screen.findByText(/could not be loaded/);
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();

    server.online = true;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Rocket");
    await screen.findByRole("button", { name: "Save" });
  });
});

describe("submitting", () => {
  it("submits a finished sheet and goes back to the dashboard", async () => {
    const sheet = server.addSheet(TEAM, JOURNAL, allScores);
    await openPage();
    await submit();

    await screen.findByText("Dashboard");
    expect(sheet).toMatchObject({ ...allScores, isSubmitted: true });
  });

  it("shows the server's reason when scoring is locked", async () => {
    const sheet = server.addSheet(TEAM, JOURNAL, allScores);
    server.locked = true;
    await openPage();
    await submit();

    await screen.findByText("Scoring is locked.");
    expect(sheet.isSubmitted).toBe(false);
    expect(screen.queryByText("Dashboard")).toBeNull();
  });
});

describe("losing the connection", () => {
  it("keeps typed scores when a save fails, and saves them on the next try", async () => {
    const sheet = server.addSheet(TEAM, JOURNAL);
    await openPage();
    const [box] = await openEmptyBoxes();
    await user.type(box, "3");
    server.online = false;
    await save();

    await screen.findByText(/Your scores are kept on this device/);
    expect(box).toHaveProperty("value", "3");

    server.online = true;
    await save();
    await screen.findByText("Scoresheet saved as draft!");
    expect(sheet.field1).toBe(3);
  });

  it("puts unsaved scores back after the page is reloaded", async () => {
    server.addSheet(TEAM, JOURNAL);
    const { unmount } = await openPage();
    const [box] = await openEmptyBoxes();
    await user.type(box, "3");
    unmount();

    await openPage();
    await screen.findByText(/restored/i);
    await save();
    await waitFor(() => expect(server.posts.at(-1)?.body).toMatchObject({ field1: 3 }));
  });
});

describe("correcting a closed contest", () => {
  beforeEach(() => {
    server.contestClosed = true;
  });

  it("asks for a name and a reason, then saves the correction", async () => {
    const sheet = server.addSheet(TEAM, JOURNAL);
    await openPage();
    const [box] = await openEmptyBoxes();
    await user.type(box, "2");
    await save();

    const dialog = await screen.findByRole("dialog");
    const confirm = within(dialog).getByRole("button", { name: "Save correction" });
    expect(confirm).toHaveProperty("disabled", true);
    await user.type(within(dialog).getByLabelText(/Your name/), "Pat Judge");
    await user.type(within(dialog).getByLabelText(/Reason/), "Typed the wrong score");
    await user.click(confirm);

    await screen.findByText("Scoresheet saved as draft!");
    expect(sheet.field1).toBe(2);
    expect(server.posts.at(-1)?.body).toMatchObject({
      correction_name: "Pat Judge",
      correction_reason: "Typed the wrong score",
    });
  });

  it("changes nothing when the correction is cancelled", async () => {
    const sheet = server.addSheet(TEAM, JOURNAL);
    await openPage();
    const [box] = await openEmptyBoxes();
    await user.type(box, "2");
    await save();
    await user.click(await screen.findByRole("button", { name: "Cancel" }));

    await screen.findByText("Correction cancelled. Your changes were not saved.");
    expect(sheet.field1).toBeUndefined();
  });
});
