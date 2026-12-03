import { createCollaboratorService } from "./collaborators";
import type { CollaboratorState } from "./collaborator-types";
export const scope = { userId: "admin", organizationId: "org" };
export function harness() {
  let state: CollaboratorState = { counter: 0, collaborators: [], companies: [{ id: "co", code: "CO", name: "Company", active: true }, { id: "other", code: "OTHER", name: "Other", active: true }], catalogs: [], previews: [] };
  let queue = Promise.resolve();
  const repository = { transaction: <T,>(org: string, work: (s: CollaboratorState) => T | Promise<T>): Promise<T> => {
    const result = queue.then(async () => {
      if (org !== "org") throw new Error("wrong org");
      const draft = structuredClone(state); const value = await work(draft); state = draft; return structuredClone(value);
    });
    queue = result.then(() => undefined, () => undefined); return result;
  } };
  const service = createCollaboratorService(repository, async () => scope);
  return { service, repository, state: () => state };
}
