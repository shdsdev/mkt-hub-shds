import { describe, expect, it } from "vitest";
import { cleanupOwnedContainer, resolveLocalDockerEndpoint, isolatedDockerEnvironment } from "./signature-test-docker";

describe("isolated signature database Docker safety", () => {
  it("honors the effective context over a misleading local DOCKER_HOST", async () => {
    await expect(resolveLocalDockerEndpoint(
      { DOCKER_CONTEXT: "remote", DOCKER_HOST: "npipe:////./pipe/docker_engine" },
      async () => "ssh://remote.example.test",
    )).rejects.toThrow("local");
  });

  it("accepts a local context even when an ignored host points elsewhere", async () => {
    expect(await resolveLocalDockerEndpoint(
      { DOCKER_CONTEXT: "desktop-linux", DOCKER_HOST: "ssh://remote.example.test" },
      async () => "npipe:////./pipe/dockerDesktopLinuxEngine",
    )).toBe("npipe:////./pipe/dockerDesktopLinuxEngine");
  });

  it("rejects named pipes targeting a remote computer", async () => {
    await expect(resolveLocalDockerEndpoint({ DOCKER_HOST: "npipe://remote/pipe/docker" }, async () => ""))
      .rejects.toThrow("local");
  });

  it("removes endpoint overrides from subprocesses without mutating the caller environment", () => {
    const original = { DOCKER_CONTEXT: "remote", DOCKER_HOST: "ssh://remote", PATH: "path" };
    expect(isolatedDockerEnvironment(original)).toEqual({ PATH: "path" });
    expect(original.DOCKER_CONTEXT).toBe("remote");
  });

  it("cleans an owned container even when launch acknowledgement was lost", async () => {
    const removed: string[] = [];
    const docker = async (args: string[]) => {
      if (args[0] === "inspect") return { stdout: "our-run\n" };
      removed.push(args.at(-1)!);
      return { stdout: "removed" };
    };
    expect(await cleanupOwnedContainer(docker, "our-container", "our-run")).toBe(true);
    expect(removed).toEqual(["our-container"]);
  });

  it("never removes a container with another ownership label", async () => {
    const calls: string[] = [];
    await expect(cleanupOwnedContainer(async (args) => {
      calls.push(args[0]);
      return { stdout: "another-run" };
    }, "collision", "our-run")).rejects.toThrow("ownership");
    expect(calls).toEqual(["inspect"]);
  });

  it("treats an absent container as clean without hiding an unavailable engine", async () => {
    expect(await cleanupOwnedContainer(async () => {
      throw Object.assign(new Error("absent"), { stderr: "Error: No such object: container" });
    }, "container", "run")).toBe(false);
    await expect(cleanupOwnedContainer(async () => {
      throw Object.assign(new Error("offline"), { stderr: "Cannot connect to Docker" });
    }, "container", "run")).rejects.toThrow("offline");
  });
});
