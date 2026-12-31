import type { ClientPerspective, SanityClient } from "@sanity/client";
import { expectTypeOf } from "vitest";

import { createTestClient } from "../src/client";
import { applyPerspective, groq } from "../src/groq";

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
declare const perspective: ClientPerspective;
expectTypeOf(createTestClient({ perspective })).toEqualTypeOf<typeof client>();
expectTypeOf(client.withConfig({ perspective })).toEqualTypeOf<typeof client>();
expectTypeOf(await client.fetch(probe, undefined, { perspective })).toEqualTypeOf<ProbeResult>();
expectTypeOf(await groq([], probe, { perspective })).toEqualTypeOf<ProbeResult>();
expectTypeOf(applyPerspective([], perspective)).toEqualTypeOf<unknown[]>();
