import type { ClientPerspective } from "@sanity/client";
import { expect, it } from "vitest";

import { createTestClient } from "../src/client";
import { applyPerspective, groq } from "../src/groq";

const documents = [
  { _id: "article.first", title: "Published" },
  { _id: "drafts.article.first", title: "Draft" },
  { _id: "drafts.new", title: "New draft" },
  { _id: "versions.one.article.first", title: "First release" },
  { _id: "versions.two.article.first", title: "Second release" },
  { _id: "versions.two.removed", _system: { delete: true } },
  { _id: "removed", title: "Still published" },
  { _id: "reference", target: { _type: "reference", _ref: "article.first" } },
];

const article = '*[_id == "article.first"][0]';
const ids = "* | order(_id asc)._id";
const rawIds = documents.map(({ _id }) => _id).toSorted();

const cases: {
  name: string;
  dataset: unknown[];
  perspective?: ClientPerspective;
  query: string;
  expected: unknown;
}[] = [
  { name: "omitted", dataset: documents, query: ids, expected: rawIds },
  { name: "raw", dataset: documents, perspective: "raw", query: ids, expected: rawIds },
  { name: "singleton raw", dataset: documents, perspective: ["raw"], query: ids, expected: rawIds },
  {
    name: "raw mixed with another layer",
    dataset: documents,
    perspective: ["raw", "drafts"],
    query: ids,
    expected: new TypeError(
      'Invalid API perspective value: "raw". The raw-perspective can not be combined with other perspectives',
    ),
  },
  {
    name: "published",
    dataset: documents,
    perspective: "published",
    query: ids,
    expected: ["article.first", "reference", "removed"],
  },
  {
    name: "drafts",
    dataset: documents,
    perspective: "drafts",
    query: '*[_id in ["article.first", "new", "removed"]] | order(_id asc)',
    expected: [
      { _id: "article.first", _originalId: "drafts.article.first", title: "Draft" },
      { _id: "new", _originalId: "drafts.new", title: "New draft" },
      { _id: "removed", _originalId: "removed", title: "Still published" },
    ],
  },
  {
    name: "previewDrafts alias",
    dataset: documents,
    perspective: "previewDrafts",
    query: `${article}.title`,
    expected: "Draft",
  },
  {
    name: "release precedence, references, and unpublishing",
    dataset: documents,
    perspective: ["one", "two"],
    query: '{"article": *[_id == "reference"][0].target->, "ids": ' + ids + "}",
    expected: {
      article: {
        _id: "article.first",
        _originalId: "versions.one.article.first",
        title: "First release",
      },
      ids: ["article.first", "reference"],
    },
  },
  {
    name: "explicit published priority",
    dataset: documents,
    perspective: ["published", "drafts", "two"],
    query: `${article}.title`,
    expected: "Published",
  },
  {
    name: "explicit draft priority",
    dataset: documents,
    perspective: ["drafts", "two"],
    query: `${article}.title`,
    expected: "Draft",
  },
  {
    name: "unknown perspective",
    dataset: documents,
    perspective: "unknown" as ClientPerspective,
    query: ids,
    expected: /Unknown perspective "unknown".*raw, published, drafts, previewDrafts.*array/,
  },
];

it.each(cases)("$name", async ({ dataset, perspective, query, expected }) => {
  if (expected instanceof TypeError) {
    const client = createTestClient({ documents: dataset });
    expect(() => createTestClient({ documents: dataset, perspective })).toThrow(expected);
    expect(() => client.withConfig({ perspective })).toThrow(expected);
    await expect(groq(dataset, query, { perspective })).rejects.toThrow(expected);
    await expect(client.fetch(query, undefined, { perspective })).rejects.toThrow(expected);
    return;
  }
  const client = createTestClient({ documents: dataset, perspective });
  const results = [groq(dataset, query, { perspective }), client.fetch(query)];
  await Promise.all(
    results.map((result) =>
      expected instanceof RegExp
        ? expect(result).rejects.toThrow(expected)
        : expect(result).resolves.toEqual(expected),
    ),
  );
});

it("uses curried defaults and accepts overrides", async () => {
  const run = groq(documents, { perspective: "drafts" });
  await expect(run(`${article}.title`)).resolves.toBe("Draft");
  await expect(run(`${article}.title`, { perspective: "published" })).resolves.toBe("Published");
  expect(applyPerspective(documents, "raw")).toBe(documents);
});

it("uses the effective fetch perspective and keeps document lookups by exact ID", async () => {
  const query = `${article}.title`;
  const client = createTestClient({ documents, perspective: "published" });
  const preview = client.withConfig({ perspective: "drafts" });
  await expect(client.fetch(query)).resolves.toBe("Published");
  await expect(preview.fetch(query)).resolves.toBe("Draft");
  expect(preview.config().perspective).toBe("drafts");
  await expect(
    preview.fetch(query, undefined, { perspective: ["one"], filterResponse: false }),
  ).resolves.toEqual({ result: "First release", query, ms: expect.any(Number) });
  expect(preview.calls.map(({ perspective }) => perspective)).toEqual(["drafts", ["one"]]);
  await expect(preview.getDocument("article.first")).resolves.toEqual(documents[0]);
  await expect(preview.getDocuments(["drafts.article.first", "new"])).resolves.toEqual([
    documents[1],
    null,
  ]);
});
