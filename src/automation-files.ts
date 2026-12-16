import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

export interface Connection {
  baseUrl: string;
  token: string;
}

/**
 * Folder where OpenBot writes the `url` and `token` files while at least one
 * agent has Local scripts turned on. Same rules as the official openbot-cli.
 */
export function defaultAutomationDir(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  home: string = homedir(),
): string {
  if (env.OPENBOT_AUTOMATION_DIR) return env.OPENBOT_AUTOMATION_DIR;
  if (platform === "darwin")
    return join(home, "Library", "Application Support", "OpenBot", "automation");
  if (platform === "win32") {
    const appData = env.APPDATA ?? join(home, "AppData", "Roaming");
    return join(appData, "OpenBot", "automation");
  }
  const configHome = env.XDG_CONFIG_HOME ?? join(home, ".config");
  return join(configHome, "OpenBot", "automation");
}

export class OpenBotNotRunningError extends Error {
  constructor(dir: string) {
    super(
      `Could not read OpenBot's url/token files in ${dir}. ` +
        "Check that OpenBot is running and that at least one agent has Local scripts turned on " +
        "(agent settings > Permissions > Local scripts).",
    );
    this.name = "OpenBotNotRunningError";
  }
}

/**
 * OpenBot only listens on http://127.0.0.1:<port>. Anything else in the `url`
 * file (another host, userinfo, a path, https, no port) is refused, so the
 * token is never sent somewhere else. Returns null when the url is not exactly that.
 */
export function loopbackBaseUrl(raw: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return null;
  }
  const port = Number(parsed.port);
  const onlyOrigin =
    parsed.protocol === "http:" &&
    parsed.hostname === "127.0.0.1" &&
    Number.isInteger(port) &&
    port > 0 &&
    parsed.username === "" &&
    parsed.password === "" &&
    (parsed.pathname === "/" || parsed.pathname === "") &&
    parsed.search === "" &&
    parsed.hash === "";
  return onlyOrigin ? `http://127.0.0.1:${port}` : null;
}

/**
 * Reads the files on every call. OpenBot picks a new port and token on each
 * start, so caching them would break after a restart.
 */
export async function readConnection(dir: string): Promise<Connection> {
  try {
    const [url, token] = await Promise.all([
      readFile(join(dir, "url"), "utf8"),
      readFile(join(dir, "token"), "utf8"),
    ]);
    const baseUrl = loopbackBaseUrl(url);
    if (!baseUrl || !token.trim()) throw new Error("bad files");
    return { baseUrl, token: token.trim() };
  } catch {
    throw new OpenBotNotRunningError(dir);
  }
}
