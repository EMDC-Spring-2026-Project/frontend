import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from "axios";
import { api } from "../lib/api";

export const JUDGE_ID = 5;

type Sheet = Record<string, unknown> & { id: number; sheetType: number; isSubmitted: boolean };
type Post = { url: string; body: Record<string, unknown> };

/**
 * Stands in for the backend. It keeps scoresheets in memory and answers the
 * requests the scoring pages make, following the backend's rules: a closed
 * contest needs a name and a reason, and locked scoring is refused.
 */
export function startFakeServer() {
  const server = {
    /** When false, requests fail as they do with no connection. */
    online: true,
    contestClosed: false,
    locked: false,
    teams: { 1: "Rocket", 2: "Comet" } as Record<number, string>,
    /** Scoresheets by "teamId:sheetType". */
    sheets: {} as Record<string, Sheet>,
    /** Every change that reached the server. */
    posts: [] as Post[],
    addSheet(teamId: number, sheetType: number, fields: Record<string, unknown> = {}) {
      const id = teamId * 100 + sheetType;
      const sheet: Sheet = { id, sheetType, isSubmitted: false, ...fields };
      server.sheets[`${teamId}:${sheetType}`] = sheet;
      return sheet;
    },
  };

  const reply = (config: InternalAxiosRequestConfig, status: number, data: unknown) => {
    const response = { config, status, data, statusText: "", headers: {} } as AxiosResponse;
    if (status < 400) return response;
    throw new AxiosError(`HTTP ${status}`, "ERR_BAD_REQUEST", config, null, response);
  };

  api.defaults.adapter = async (config) => {
    const url = config.url ?? "";
    if (!server.online) throw new AxiosError("Network Error", "ERR_NETWORK", config);

    if (config.method === "get") {
      const sheetUrl = url.match(/getByTeamJudge\/(\d+)\/\d+\/(\d+)\//);
      if (sheetUrl) {
        const sheet = server.sheets[`${sheetUrl[2]}:${sheetUrl[1]}`];
        return sheet
          ? reply(config, 200, { ScoreSheet: { ...sheet } })
          : reply(config, 404, { detail: "Not found." });
      }
      const sheetIdUrl = url.match(/\/api\/scoreSheet\/get\/(\d+)\//);
      if (sheetIdUrl) {
        const sheet = Object.values(server.sheets).find((s) => s.id === Number(sheetIdUrl[1]));
        return sheet
          ? reply(config, 200, { ScoreSheet: { ...sheet } })
          : reply(config, 404, { detail: "Not found." });
      }
      const type = Number(url.match(/multiTeam(Run|General)Penalties/)?.[1] === "Run" ? 4 : 5);
      if (url.includes("/multiTeam")) {
        const teams = Object.entries(server.teams)
          .filter(([id]) => server.sheets[`${id}:${type}`])
          .map(([id, team_name]) => ({
            team_id: Number(id),
            team_name,
            scoresheet: { ...server.sheets[`${id}:${type}`] },
          }));
        return reply(config, 200, { teams });
      }
      const teamUrl = url.match(/\/api\/team\/get\/(\d+)\//);
      if (teamUrl) {
        const id = Number(teamUrl[1]);
        return reply(config, 200, { Team: { id, team_name: server.teams[id] } });
      }
    }

    if (config.method === "post" && url.startsWith("/api/scoreSheet/edit/")) {
      const { correction_name, correction_reason, ...changes } = JSON.parse(config.data);
      server.posts.push({ url, body: JSON.parse(config.data) });
      if (server.locked) return reply(config, 409, { detail: "Scoring is locked." });
      if (server.contestClosed && !(correction_name && correction_reason)) {
        return reply(config, 400, { correction_required: true });
      }
      const sheet = Object.values(server.sheets).find((s) => s.id === changes.id);
      if (!sheet) return reply(config, 404, { detail: "Not found." });
      Object.assign(sheet, changes);
      return reply(config, 200, { edit_score_sheets: { ...sheet }, updated_sheet: { ...sheet } });
    }

    // Refreshing the dashboard's submitted marks after a group save.
    if (url.includes("/getSheetsByJudge/")) return reply(config, 200, { mappings: [] });

    throw new Error(`The fake server has no answer for ${config.method} ${url}`);
  };

  return server;
}

export type FakeServer = ReturnType<typeof startFakeServer>;
