#!/usr/bin/env node
/**
 * Writes this repo's live OpenAPI document to docs/api/openapi.json.
 *
 * The document is built with zod-to-openapi from the src/dtos/*.openapi.ts
 * files (see src/openapi/modules.ts). Never edit the JSON output directly;
 * edit those files, or docs/api/descriptions.yaml (via
 * scripts/enrich_openapi.py), instead.
 */

const fs = require("fs");
const path = require("path");

const OUTPUT_PATH = path.join(__dirname, "..", "docs", "api", "openapi.json");

// Importing modules registers every endpoint before the document is built.
require("../dist/src/openapi/modules");
const { generateOpenApiDocument } = require("../dist/src/openapi/document");
const spec = generateOpenApiDocument();

fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
fs.writeFileSync(OUTPUT_PATH, JSON.stringify(spec, null, 2));

console.log(`Wrote OpenAPI spec to ${OUTPUT_PATH}`);
