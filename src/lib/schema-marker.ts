// The number of the newest migration this build needs (db/migrations). A unit test fails until they match.
export const SCHEMA_MARKER = '0019';
export const SCHEMA_HEADER = 'x-almash-schema';
export const APP_VERSION = process.env.APP_VERSION ?? '0.1.0-r1';
