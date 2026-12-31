import type { SanityClient } from "@sanity/client";
import { expectTypeOf } from "vitest";

import { createTestClient } from "../src/client";

declare module "@sanity/client" {
  interface SanityQueries {
    '*[_type == "__testClientTypegenProbe"]{ title }': Array<{ title: string | null }>;
  }
}

type ProbeResult = Array<{ title: string | null }>;

const client = createTestClient({});
const probe = '*[_type == "__testClientTypegenProbe"]{ title }';

expectTypeOf(client).toExtend<Pick<SanityClient, "fetch">>();
expectTypeOf(await client.fetch(probe)).toEqualTypeOf<ProbeResult>();
expectTypeOf(await client.fetch(probe, undefined, { filterResponse: false }))
  .toHaveProperty("result")
  .toEqualTypeOf<ProbeResult>();
expectTypeOf(await client.fetch("123")).toBeAny();
expectTypeOf(await client.fetch<number>("123")).toEqualTypeOf<number>();

const queryless = await client.fetch(probe, undefined, {
  filterResponse: false,
  returnQuery: false,
});
expectTypeOf(queryless.result).toEqualTypeOf<ProbeResult>();
expectTypeOf(queryless).not.toHaveProperty("query");
