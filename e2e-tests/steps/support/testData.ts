// Front configuration and collection: fixtures/s3/facia-tool-store-local;
// the open front is selected by fixtures/dynamodb/user-data-e2e.json.
export const frontTitle = "Test Editorial Front";
export const collectionTitle = "E2E Editorial Collection";
// Content API responses: fixtures/wiremock/content-api/__files.
export const articleTitle = "Synthetic E2E article";

// Event graphics are client constants, not WireMock records (constants/eventGraphics.ts).
export const eventGraphicTitles = [
  "US general 2024 — congress",
  "US general 2026 — congress",
] as const;
export const eventGraphicKind = "Election Tracker";