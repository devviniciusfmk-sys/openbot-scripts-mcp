import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  defaultAutomationDir,
  loopbackBaseUrl,
  OpenBotNotRunningError,
  readConnection,
} from "../src/automation-files.js";

describe("defaultAutomationDir", () => {
  it("follows the folders from OpenBot's docs", () => {
    expect(defaultAutomationDir("linux", {}, "/home/ana")).toBe(
      join("/home/ana", ".config", "OpenBot", "automation"),
    );
    expect(defaultAutomationDir("darwin", {}, "/Users/ana")).toBe(
      join("/Users/ana", "Library", "Application Support", "OpenBot", "automation"),
    );
    expect(
      defaultAutomationDir("win32", { APPDATA: "C:/Users/ana/AppData/Roaming" }, "C:/Users/ana"),
    ).toBe(join("C:/Users/ana/AppData/Roaming", "OpenBot", "automation"));
  });

  it("lets OPENBOT_AUTOMATION_DIR win", () => {
    expect(defaultAutomationDir("linux", { OPENBOT_AUTOMATION_DIR: "/tmp/dev" }, "/home/ana")).toBe(
      "/tmp/dev",
    );
  });
});

describe("readConnection", () => {
  it("trims the files and drops a trailing slash", async () => {
    const dir = await mkdtemp(join(tmpdir(), "obt-"));
    await writeFile(join(dir, "url"), "http://127.0.0.1:60389/\n");
    await writeFile(join(dir, "token"), "abc\n");
    await expect(readConnection(dir)).resolves.toEqual({
      baseUrl: "http://127.0.0.1:60389",
      token: "abc",
    });
  });

  it("explains what to do when OpenBot is not running", async () => {
    await expect(readConnection("/does/not/exist")).rejects.toBeInstanceOf(OpenBotNotRunningError);
    await expect(readConnection("/does/not/exist")).rejects.toThrow(/Local scripts/);
  });

  it("refuses a url that is not loopback", async () => {
    const dir = await mkdtemp(join(tmpdir(), "obt-"));
    await writeFile(join(dir, "url"), "http://evil.example.com:80");
    await writeFile(join(dir, "token"), "abc");
    await expect(readConnection(dir)).rejects.toBeInstanceOf(OpenBotNotRunningError);
  });
});

describe("loopbackBaseUrl", () => {
  it("accepts only http://127.0.0.1:<port>", () => {
    expect(loopbackBaseUrl("http://127.0.0.1:60389")).toBe("http://127.0.0.1:60389");
    expect(loopbackBaseUrl(" http://127.0.0.1:60389/ \n")).toBe("http://127.0.0.1:60389");
  });

  it.each([
    "http://127.0.0.1:60389@evil.example.com",
    "http://user:pass@127.0.0.1:60389",
    "http://127.0.0.1.evil.example.com:60389",
    "http://localhost:60389",
    "https://127.0.0.1:60389",
    "http://127.0.0.1",
    "http://127.0.0.1:60389/v1",
    "http://127.0.0.1:60389?x=1",
    "not a url",
  ])("refuses %s", (raw) => {
    expect(loopbackBaseUrl(raw)).toBeNull();
  });
});
