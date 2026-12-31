import { expectTypeOf, test } from "vitest";

import { defineDataset, ref } from "../src/fixtures";
import { groq } from "../src/groq";
import type { AllSanitySchemaTypes, FixtureQueryResult } from "./fixtures/sanity.types";

const QUERY = '*[_type == "post" && _id == "__fixtureTypegenProbe"]{"authorName": author->name}';
const define = defineDataset<AllSanitySchemaTypes>();

test("checks fixtures against the matching schema member", () => {
  // @ts-expect-error assigning an ID does not make a slug a document type
  define([{ _id: "1", _type: "slug", current: "hello" }]);
  // @ts-expect-error a slug without an ID is an object type, not a document
  define([{ _type: "slug", current: "hello" }]);
  // @ts-expect-error unknown document type
  define([{ _id: "1", _type: "draft", title: "Draft" }]);
  // @ts-expect-error title is required
  define([{ _id: "1", _type: "post" }]);
  // @ts-expect-error title must be a string
  define([{ _id: "1", _type: "post", title: 42 }]);
  // @ts-expect-error name belongs to authors, not posts
  define([{ _id: "1", _type: "post", title: "Hello", name: "Ada" }]);
  define([
    // @ts-expect-error author reference has no extra field
    { _id: "1", _type: "post", title: "Hello", author: { ...ref("ada"), extra: true } },
  ]);
});

test("preserves fixture literals and resolves the generated query result", async () => {
  const dataset = define([
    {
      _id: "__fixtureTypegenProbe",
      _type: "post",
      title: "Hello",
      author: ref("ada"),
      contributors: [ref("ada", "credit")],
    },
    { _id: "ada", _type: "author", name: "Ada" },
  ]);

  expectTypeOf<(typeof dataset)[number]["_type"]>().toEqualTypeOf<"post" | "author">();
  expectTypeOf<(typeof dataset)[number]["_rev"]>().toEqualTypeOf<string>();
  expectTypeOf(await groq(dataset, QUERY)).toEqualTypeOf<FixtureQueryResult>();
});

test("accepts the README fixture call with a mixed TypeGen union", () => {
  const dataset = defineDataset<AllSanitySchemaTypes>()([
    { _id: "ada", _type: "author", name: "Ada" },
    { _id: "post-1", _type: "post", title: "Hello", author: ref("ada") },
  ]);

  expectTypeOf<(typeof dataset)[number]["_type"]>().toEqualTypeOf<"author" | "post">();
});
