// Handwritten fixture that mirrors output from Sanity TypeGen.

export type Author = {
  _id: string;
  _type: "author";
  _createdAt: string;
  _updatedAt: string;
  _rev: string;
  name: string;
};

export type Post = {
  _id: string;
  _type: "post";
  _createdAt: string;
  _updatedAt: string;
  _rev: string;
  title: string;
  author?: {
    _ref: string;
    _type: "reference";
    _weak?: boolean;
    [internalGroqTypeReferenceTo]?: "author";
  };
  contributors?: Array<{
    _key: string;
    _ref: string;
    _type: "reference";
    _weak?: boolean;
    [internalGroqTypeReferenceTo]?: "author";
  }>;
};

export type Markdown = string;

export type Slug = {
  _type: "slug";
  current?: string;
  source?: string;
};

export type SanityImageAsset = {
  _id: string;
  _type: "sanity.imageAsset";
  _createdAt: string;
  _updatedAt: string;
  _rev: string;
  originalFilename?: string;
  mimeType?: string;
  size?: number;
  url?: string;
};

export type Geopoint = {
  _type: "geopoint";
  lat?: number;
  lng?: number;
  alt?: number;
};

export declare const internalGroqTypeReferenceTo: unique symbol;
export type AllSanitySchemaTypes = Author | Post | Markdown | Slug | SanityImageAsset | Geopoint;

// Query: *[_type == "post" && _id == "__fixtureTypegenProbe"]{"authorName": author->name}
export type FixtureQueryResult = Array<{ authorName: string | null }>;

declare global {
  interface SanityQueries {
    '*[_type == "post" && _id == "__fixtureTypegenProbe"]{"authorName": author->name}': FixtureQueryResult;
  }
}

declare module "@sanity/client" {
  interface SanityQueries extends globalThis.SanityQueries {}
}
