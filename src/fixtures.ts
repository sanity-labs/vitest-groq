type SystemFields = {
  _createdAt: string;
  _updatedAt: string;
  _rev: string;
};

type DocumentMembers<Schema> = Extract<Schema, { _id: string; _type: string }>;

type Fixture<Schema> = Schema extends unknown
  ? Omit<Schema, keyof SystemFields> &
      Partial<Pick<Schema, Extract<keyof Schema, keyof SystemFields>>> &
      Partial<SystemFields>
  : never;

// Distribute over schema unions so keys must come from a compatible member.
type Exact<Value, Shape> = Shape extends unknown
  ? Value extends Shape
    ? Shape extends readonly (infer Item)[]
      ? { [Index in keyof Value]: Exact<Value[Index], Item> }
      : Shape extends object
        ? { [Key in keyof Value]: Key extends keyof Shape ? Exact<Value[Key], Shape[Key]> : never }
        : Value
    : never
  : never;

type FilledDocument<Doc> = Doc extends unknown
  ? Omit<Doc, keyof SystemFields> & SystemFields
  : never;

/**
 * Defaults for missing fixture system fields. Explicit document values take precedence.
 *
 * @public
 */
export interface DatasetOptions {
  /** Default for both timestamps. Defaults to the Unix epoch in ISO 8601 format. */
  timestamp?: string;
  /** Default revision generator. Receives the document ID, or an empty string if absent. */
  revision?: (id: string) => string;
}

/**
 * Define an in-memory dataset against a TypeGen schema union.
 *
 * Each document is checked by `_type` against members with a string `_id` and
 * `_type`. Omitted or undefined timestamps use `options.timestamp` or `1970-01-01T00:00:00.000Z`.
 * Missing revisions use `options.revision(id)` or `fixture-` followed by the ID.
 * The function returns shallow copies and checks schema compatibility at compile time.
 *
 * @public
 */
export function defineDataset<Schema>() {
  return <const Docs extends readonly Fixture<DocumentMembers<Schema>>[]>(
    docs: Docs & { [Index in keyof Docs]: Exact<Docs[Index], Fixture<DocumentMembers<Schema>>> },
    {
      timestamp = "1970-01-01T00:00:00.000Z",
      revision = (id) => `fixture-${id}`,
    }: DatasetOptions = {},
  ): FilledDocument<Docs[number]>[] =>
    // The map preserves each inferred document and replaces its optional system fields.
    docs.map((doc) => {
      const { _createdAt: createdAt, _updatedAt: updatedAt, _rev: rev } = doc;
      const id = "_id" in doc ? doc["_id"] : undefined;
      return {
        ...doc,
        _createdAt: createdAt ?? timestamp,
        _updatedAt: updatedAt ?? timestamp,
        _rev: rev ?? revision(typeof id === "string" ? id : ""),
      };
    }) as unknown as FilledDocument<Docs[number]>[];
}

/**
 * Make a reference to a fixture document by ID.
 *
 * @public
 */
export function ref<Id extends string>(id: Id): { _type: "reference"; _ref: Id };
/**
 * Make a reference with a key for use in an array.
 *
 * @public
 */
export function ref<Id extends string, Key extends string>(
  id: Id,
  key: Key,
): { _type: "reference"; _ref: Id; _key: Key };
export function ref(id: string, key?: string) {
  const reference = { _type: "reference" as const, _ref: id };
  return key === undefined ? reference : { ...reference, _key: key };
}
