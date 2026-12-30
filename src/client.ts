import type {
  Any,
  ClientPerspective,
  ClientReturn,
  FilteredResponseQueryOptions,
  QueryParams,
  QueryWithoutParams,
  RawQueryResponse,
} from "@sanity/client";

import { groq } from "./groq";
import { validateApiPerspective } from "./perspective";

/** Dataset and GROQ evaluation options for an in-memory client. @public */
export interface TestClientOptions {
  documents?: unknown[];
  datasets?: Record<string, unknown[]>;
  dataset?: string;
  projectId?: string;
  apiVersion?: string;
  perspective?: ClientPerspective;
  timestamp?: Date;
  identity?: string;
}

/** Effective configuration of an in-memory client. @public */
export interface TestClientConfig {
  dataset: string;
  projectId?: string;
  apiVersion?: string;
  perspective?: ClientPerspective;
}

/** A read attempted through an in-memory client. @public */
export interface TestClientCall {
  readonly method: "fetch" | "getDocument" | "getDocuments";
  readonly query?: string;
  readonly params?: Readonly<QueryParams>;
  readonly dataset: string;
  readonly perspective?: ClientPerspective;
}

const ignoredFetchOptions = ["tag", "signal", "cache", "next"] as const;
const supportedFetchOptions = [
  "filterResponse",
  "returnQuery",
  "perspective",
  ...ignoredFetchOptions,
] as const;
type FetchOptions = Pick<
  FilteredResponseQueryOptions,
  Extract<keyof FilteredResponseQueryOptions, (typeof ignoredFetchOptions)[number]>
> & {
  filterResponse?: boolean;
  returnQuery?: boolean;
  perspective?: ClientPerspective;
};

/** Read operations supported by the in-memory client. @public */
export interface TestClient {
  fetch<
    R = Any,
    Q extends QueryWithoutParams = QueryWithoutParams,
    const G extends string = string,
  >(
    query: G,
    params?: Q | QueryWithoutParams,
  ): Promise<ClientReturn<G, R>>;
  fetch<
    R = Any,
    Q extends QueryParams | QueryWithoutParams = QueryParams,
    const G extends string = string,
  >(
    query: G,
    params: Q extends QueryWithoutParams ? QueryWithoutParams : Q,
    options?: FetchOptions & { filterResponse?: true },
  ): Promise<ClientReturn<G, R>>;
  fetch<
    R = Any,
    Q extends QueryParams | QueryWithoutParams = QueryParams,
    const G extends string = string,
  >(
    query: G,
    params: Q extends QueryWithoutParams ? QueryWithoutParams : Q,
    options: FetchOptions & { filterResponse: false; returnQuery?: true },
  ): Promise<RawQueryResponse<ClientReturn<G, R>>>;
  fetch<
    R = Any,
    Q extends QueryParams | QueryWithoutParams = QueryParams,
    const G extends string = string,
  >(
    query: G,
    params: Q extends QueryWithoutParams ? QueryWithoutParams : Q,
    options: FetchOptions & { filterResponse: false; returnQuery: false },
  ): Promise<Omit<RawQueryResponse<ClientReturn<G, R>>, "query">>;
  getDocument<R extends Record<string, Any> = Record<string, Any>>(
    id: string,
  ): Promise<R | undefined>;
  getDocuments<R extends Record<string, Any> = Record<string, Any>>(
    ids: string[],
  ): Promise<(R | null)[]>;
  withConfig(config?: Partial<TestClientConfig>): TestClient;
  config(): TestClientConfig;
  readonly calls: readonly TestClientCall[];
}

function unimplementedMethod(path: string) {
  return new Proxy(
    () => {
      throw new Error(`createTestClient does not implement ${path}`);
    },
    {
      get(target, name, receiver) {
        return typeof name === "string"
          ? unimplementedMethod(`${path}.${name}`)
          : Reflect.get(target, name, receiver);
      },
    },
  );
}

/** Create a read-only Sanity client backed by in-memory datasets. @public */
export function createTestClient({
  dataset: defaultDataset = "test",
  documents: defaultDocuments,
  datasets,
  projectId: defaultProjectId,
  apiVersion,
  perspective: defaultPerspective,
  timestamp,
  identity,
}: TestClientOptions): TestClient {
  const stores = new Map(Object.entries(datasets ?? {}));
  stores.set(defaultDataset, defaultDocuments ?? stores.get(defaultDataset) ?? []);

  function clientFor(config: TestClientConfig): TestClient {
    validateApiPerspective(config.perspective);
    const { dataset, projectId } = config;
    const documents = stores.get(dataset);
    if (!documents) {
      throw new Error(
        `Unknown dataset "${dataset}". Known datasets: ${[...stores.keys()].join(", ")}`,
      );
    }

    const calls: TestClientCall[] = [];
    const findDocument = (id: string) =>
      documents.find(
        (doc) => typeof doc === "object" && doc !== null && "_id" in doc && doc["_id"] === id,
      );

    const client: TestClient = {
      get calls() {
        return calls.slice();
      },
      async fetch(query: string, params?: QueryParams, options?: FetchOptions) {
        const perspective = options?.perspective ?? config.perspective;
        calls.push({
          method: "fetch",
          query,
          params: params && { ...params },
          dataset,
          ...(perspective === undefined
            ? {}
            : { perspective: Array.isArray(perspective) ? [...perspective] : perspective }),
        });
        for (const name of optionNames(options)) {
          if (!supportedFetchOptions.some((supported) => supported === name)) {
            throw new Error(`createTestClient does not support the fetch option "${name}"`);
          }
        }
        const start = performance.now();
        const result = await groq(documents, query, {
          params,
          timestamp,
          identity,
          perspective,
          sanity: projectId === undefined ? undefined : { projectId, dataset },
        });
        if (options?.filterResponse === false) {
          const response = { result, ms: performance.now() - start };
          return options.returnQuery === false ? response : { ...response, query };
        }
        return result;
      },
      async getDocument<R>(id: string) {
        calls.push({ method: "getDocument", dataset });
        return findDocument(id) as R | undefined;
      },
      async getDocuments<R>(ids: string[]) {
        calls.push({ method: "getDocuments", dataset });
        return ids.map((id) => (findDocument(id) as R | undefined) ?? null);
      },
      withConfig(partial) {
        return clientFor({ ...config, ...partial, dataset: partial?.dataset ?? dataset });
      },
      config() {
        return { ...config };
      },
    };

    return new Proxy(client, {
      get(target, name, receiver) {
        if (typeof name !== "string" || name in target || name === "then" || name === "toJSON") {
          return Reflect.get(target, name, receiver);
        }
        return unimplementedMethod(name);
      },
    });
  }

  return clientFor({
    dataset: defaultDataset,
    projectId: defaultProjectId,
    apiVersion,
    ...(defaultPerspective === undefined ? {} : { perspective: defaultPerspective }),
  });
}

// The real client reads options with `in` and property access, so inherited keys count too.
function optionNames(options: object | undefined): string[] {
  const names = new Set<string>();
  for (
    let layer = options;
    layer && layer !== Object.prototype;
    layer = Object.getPrototypeOf(layer) as object | undefined
  ) {
    for (const name of Object.getOwnPropertyNames(layer)) names.add(name);
  }
  return [...names];
}
