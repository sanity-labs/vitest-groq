import { expect, test } from "vitest";

import { defineDataset, ref } from "../src/fixtures";
import { groq } from "../src/groq";
import type { AllSanitySchemaTypes } from "./fixtures/sanity.types";

const define = defineDataset<AllSanitySchemaTypes>();

test("fills omitted system fields without changing the input", () => {
  const author = { _id: "ada", _type: "author", name: "Ada" } as const;

  expect(define([author])).toEqual([
    {
      ...author,
      _createdAt: "1970-01-01T00:00:00.000Z",
      _updatedAt: "1970-01-01T00:00:00.000Z",
      _rev: "fixture-ada",
    },
  ]);
  expect(author).not.toHaveProperty("_rev");
});

test("uses provided defaults and preserves explicit system fields", () => {
  const timestamp = "2025-01-01T00:00:00.000Z";
  const created = "2024-01-01T00:00:00.000Z";
  const dataset = define(
    [
      { _id: "ada", _type: "author", name: "Ada", _createdAt: created, _rev: "given" },
      { _id: "grace", _type: "author", name: "Grace" },
    ],
    { timestamp, revision: (id) => `rev-${id}` },
  );

  expect(dataset).toMatchObject([
    { _createdAt: created, _updatedAt: timestamp, _rev: "given" },
    { _createdAt: timestamp, _updatedAt: timestamp, _rev: "rev-grace" },
  ]);
});

test("creates references with an optional array key", () => {
  expect(ref("ada")).toEqual({ _type: "reference", _ref: "ada" });
  expect(ref("ada", "credit")).toEqual({ _type: "reference", _ref: "ada", _key: "credit" });
});

test("dereferences a fixture document in GROQ", async () => {
  const dataset = define([
    { _id: "post-1", _type: "post", title: "Hello", author: ref("ada") },
    { _id: "ada", _type: "author", name: "Ada" },
  ]);

  expect(await groq(dataset, '*[_type == "post"]{"authorName": author->name}')).toEqual([
    { authorName: "Ada" },
  ]);
});
