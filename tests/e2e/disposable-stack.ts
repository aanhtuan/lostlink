import { expect } from "@playwright/test";
import { readFileSync } from "node:fs";

export function readDisposableStack(baseURL: string | undefined) {
  const config = JSON.parse(
    readFileSync(
      process.env.LOSTLINK_CONNECTION_STATUS ||
        "artifacts/lost-connection-test/status.json",
      "utf8",
    ),
  );
  const allowedStacks =
    process.env.GITHUB_ACTIONS === "true"
      ? [["http://localhost:8081", "http://127.0.0.1:56321"]]
      : [
          ["http://localhost:8082", "http://127.0.0.1:57321"],
          ["http://localhost:8086", "http://127.0.0.1:59321"],
        ];
  expect(allowedStacks).toContainEqual([baseURL, config.API_URL]);
  return config as {
    API_URL: string;
    ANON_KEY: string;
    SERVICE_ROLE_KEY: string;
  };
}
