import type { ClientPerspective } from "@sanity/client";

export function validateApiPerspective(perspective: unknown): void {
  if (Array.isArray(perspective) && perspective.length > 1 && perspective.includes("raw")) {
    throw new TypeError(
      'Invalid API perspective value: "raw". The raw-perspective can not be combined with other perspectives',
    );
  }
}

/** Build the dataset view for an in-memory GROQ query. @public */
export function applyPerspective(documents: unknown[], perspective?: ClientPerspective): unknown[] {
  validateApiPerspective(perspective);
  if (
    perspective === undefined ||
    perspective === "raw" ||
    (Array.isArray(perspective) && perspective.length === 1 && perspective[0] === "raw")
  ) {
    return documents;
  }
  if (perspective === "published") {
    return documents.filter((document) => {
      const id = getId(document);
      return !id?.startsWith("drafts.") && !id?.startsWith("versions.");
    });
  }

  const layers = Array.isArray(perspective)
    ? [...perspective, "published"]
    : perspective === "drafts" || perspective === "previewDrafts"
      ? ["drafts", "published"]
      : undefined;
  if (!layers) {
    throw new Error(
      `Unknown perspective "${perspective}". Expected raw, published, drafts, previewDrafts, or an array of release IDs.`,
    );
  }

  const winners = new Map<
    string | number,
    { priority: number; document: unknown; deleted?: boolean }
  >();
  for (const [index, document] of documents.entries()) {
    const originalId = getId(document);
    if (originalId === undefined) {
      winners.set(index, { priority: 0, document });
      continue;
    }

    const version = /^versions\.([^.]+)\.(.+)$/.exec(originalId);
    const draft = originalId.startsWith("drafts.");
    if (!version && originalId.startsWith("versions.")) {
      continue;
    }

    const [
      ,
      layer = draft ? "drafts" : "published",
      id = draft ? originalId.slice("drafts.".length) : originalId,
    ] = version ?? [];
    // Release IDs cannot stand in for the built-in draft and published layers.
    if (version && (layer === "drafts" || layer === "published")) {
      continue;
    }
    const priority = layers.indexOf(layer);
    if (priority === -1 || (winners.get(id)?.priority ?? Infinity) <= priority) {
      continue;
    }

    const fields = document as Record<string, unknown>;
    const system = fields["_system"];
    const deleted =
      version !== null &&
      typeof system === "object" &&
      system !== null &&
      "delete" in system &&
      system.delete === true;
    winners.set(id, {
      priority,
      document: { ...fields, _id: id, _originalId: originalId },
      deleted,
    });
  }

  return Array.from(winners.values())
    .filter(({ deleted }) => !deleted)
    .map(({ document }) => document);
}

function getId(document: unknown): string | undefined {
  if (typeof document === "object" && document !== null && "_id" in document) {
    const id = document["_id"];
    return typeof id === "string" ? id : undefined;
  }
}
