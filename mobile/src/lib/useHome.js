import { useResource } from "./useResource.js";
import { homeResource } from "./resources.js";

// Home data comes from the shared store. The greeting is chosen on the Home screen itself.
export function useHome(branchSlug) {
  const entry = useResource(branchSlug ? homeResource(branchSlug) : null);
  return { ...entry, pullRefresh: entry.refresh };
}
