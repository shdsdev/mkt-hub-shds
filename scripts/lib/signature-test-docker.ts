type DockerCommand = (args: string[]) => Promise<{ stdout: string }>;

export function isolatedDockerEnvironment(environment: Record<string, string | undefined>): Record<string, string | undefined> {
  const copy = { ...environment };
  delete copy.DOCKER_CONTEXT;
  delete copy.DOCKER_HOST;
  return copy;
}

export async function resolveLocalDockerEndpoint(
  environment: Record<string, string | undefined>,
  inspectContext: (context?: string) => Promise<string>,
): Promise<string> {
  const endpoint = (environment.DOCKER_CONTEXT
    ? await inspectContext(environment.DOCKER_CONTEXT)
    : environment.DOCKER_HOST || await inspectContext()).trim();
  if (!/^npipe:\/{2,4}\.\/pipe\/[a-zA-Z0-9_.-]+$/.test(endpoint) && !/^unix:\/\/\/[^?#]+$/.test(endpoint)) {
    throw new Error("Refusing a non-local Docker endpoint.");
  }
  return endpoint;
}

export async function cleanupOwnedContainer(
  docker: DockerCommand,
  name: string,
  verificationId: string,
): Promise<boolean> {
  let label: string;
  try {
    label = (await docker([
      "inspect", "--format", '{{ index .Config.Labels "com.marketing-hub.verification-id" }}', name,
    ])).stdout.trim();
  } catch (error) {
    const stderr = error && typeof error === "object" && "stderr" in error ? String(error.stderr) : "";
    if (/No such (object|container)/i.test(stderr)) return false;
    throw error;
  }
  if (label !== verificationId) throw new Error("Refusing container cleanup: ownership does not match.");
  await docker(["rm", "--force", name]);
  return true;
}
