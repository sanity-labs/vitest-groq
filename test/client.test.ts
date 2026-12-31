import type { SanityClient } from "@sanity/client";
import { describe, expect, it } from "vitest";

import type { TestClient } from "../src/client";
import { createTestClient } from "../src/client";

const firstId = "one";
const secondId = "two";
const first = { _id: firstId, title: "First" };
const second = { _id: secondId, title: "Second" };

async function readBoth(client: Pick<SanityClient, "fetch"> & Pick<TestClient, "withConfig">) {
  const alternate = client.withConfig({ dataset: "alternate" });
  const fromDefault = await client.fetch("*[].title");
  const fromAlternate = await alternate.fetch("*[].title");
  return { fromDefault, fromAlternate, alternate };
}

function readQueryless(client: Pick<SanityClient, "fetch">) {
  return client.fetch("1", undefined, {
    filterResponse: false,
    returnQuery: false,
    tag: "test",
    signal: new AbortController().signal,
  });
}

describe("createTestClient", () => {
  it("fetches with params and logs filtered and unfiltered reads", async () => {
    const client = createTestClient({ documents: [first, second] });
    const query = "*[_id == $id][0].title";
    const params = { id: firstId };

    await expect(client.fetch(query, params)).resolves.toBe("First");
    const response = await client.fetch(query, params, { filterResponse: false });
    expect(response).toEqual({ result: "First", ms: expect.any(Number), query });
    expect(response.ms).toBeGreaterThanOrEqual(0);
    expect(client.calls).toEqual([
      { method: "fetch", dataset: "test", query, params },
      { method: "fetch", dataset: "test", query, params },
    ]);
  });

  it("supports queryless responses and ignores transport options through the Sanity fetch type", async () => {
    await expect(readQueryless(createTestClient({}))).resolves.toEqual({
      result: 1,
      ms: expect.any(Number),
    });
  });

  it.each([
    ["perspective", "published"],
    ["resultSourceMap", true],
    ["stega", true],
    ["useCdn", false],
    ["headers", { Authorization: "Bearer example" }],
    ["unknown", undefined],
  ])("rejects the fetch option %s through the Sanity fetch type", async (name, value) => {
    function read(client: Pick<SanityClient, "fetch">) {
      return client.fetch("1", undefined, { [name]: value });
    }

    await expect(read(createTestClient({}))).rejects.toThrow(
      new Error(`createTestClient does not support the fetch option "${name}"`),
    );
  });

  it.each([
    ["perspective", "published"],
    ["stega", true],
  ])("rejects the fetch option %s when inherited from a prototype", async (name, value) => {
    const options = Object.create({ [name]: value }) as Record<string, unknown>;
    function read(client: Pick<SanityClient, "fetch">) {
      return client.fetch("1", undefined, options);
    }

    await expect(read(createTestClient({}))).rejects.toThrow(
      new Error(`createTestClient does not support the fetch option "${name}"`),
    );
  });

  it("gets documents in requested order with missing entries", async () => {
    const client = createTestClient({ documents: [first, null, second] });

    await expect(client.getDocument(firstId)).resolves.toEqual(first);
    await expect(client.getDocument("missing")).resolves.toBeUndefined();
    await expect(client.getDocuments([secondId, "missing", firstId, secondId])).resolves.toEqual([
      second,
      null,
      first,
      second,
    ]);
    expect(client.calls).toEqual([
      { method: "getDocument", dataset: "test" },
      { method: "getDocument", dataset: "test" },
      { method: "getDocuments", dataset: "test" },
    ]);
  });

  it("switches datasets through a structural client and isolates call logs", async () => {
    const client = createTestClient({
      dataset: "primary",
      documents: [first],
      datasets: { alternate: [second] },
      projectId: "project",
      apiVersion: "2025-01-01",
    });
    const { fromDefault, fromAlternate, alternate } = await readBoth(client);
    expect(fromDefault).toEqual(["First"]);
    expect(fromAlternate).toEqual(["Second"]);
    expect(client.config()).toEqual({
      dataset: "primary",
      projectId: "project",
      apiVersion: "2025-01-01",
    });
    expect(alternate.config()).toEqual({ ...client.config(), dataset: "alternate" });
    expect(client.calls).toEqual([{ method: "fetch", query: "*[].title", dataset: "primary" }]);
    expect(alternate.calls).toEqual([
      { method: "fetch", query: "*[].title", dataset: "alternate" },
    ]);

    const primary = alternate.withConfig({ dataset: "primary" });
    expect(primary.calls).toEqual([]);
    await expect(primary.getDocument(firstId)).resolves.toEqual(first);
  });

  it("forwards timestamp and identity across configuration changes", async () => {
    const timestamp = new Date("2025-01-01T00:00:00.000Z");
    const client = createTestClient({ timestamp, identity: "test-user", projectId: "project" });
    const configured = client.withConfig({ projectId: "other" });
    await expect(
      configured.fetch("[now(), identity(), sanity::dataset(), sanity::projectId()]"),
    ).resolves.toEqual([timestamp.toISOString(), "test-user", "test", "other"]);
  });

  it("names unknown datasets and lists available ones", () => {
    const client = createTestClient({ datasets: { alternate: [] } });
    expect(() => client.withConfig({ dataset: "missing" })).toThrow(
      /Unknown dataset "missing". Known datasets: .*alternate.*test/,
    );
  });

  it("throws a descriptive error for unsupported methods", () => {
    const client = createTestClient({});
    expect(() => Reflect.get(client, "create")(first)).toThrow(
      new Error("createTestClient does not implement create"),
    );
    expect(() => Reflect.get(client, "assets").upload()).toThrow(
      new Error("createTestClient does not implement assets.upload"),
    );
    expect(() => Reflect.get(client, "observable").fetch()).toThrow(
      new Error("createTestClient does not implement observable.fetch"),
    );
    expect(Reflect.get(client, "then")).toBeUndefined();
    expect(Reflect.get(client, "toJSON")).toBeUndefined();
  });
});
