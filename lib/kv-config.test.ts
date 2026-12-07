import test from "node:test";
import assert from "node:assert/strict";
import {readKvConfig} from "./kv-config.ts";

test("readKvConfig returns the url and token when both are set", () => {
  assert.deepEqual(
    readKvConfig({KV_REST_API_URL: "https://example-kv.upstash.io", KV_REST_API_TOKEN: "test-token"}),
    {url: "https://example-kv.upstash.io", token: "test-token"}
  );
});

test("readKvConfig trims surrounding whitespace", () => {
  assert.deepEqual(
    readKvConfig({KV_REST_API_URL: "  https://example-kv.upstash.io  ", KV_REST_API_TOKEN: "\ttest-token\n"}),
    {url: "https://example-kv.upstash.io", token: "test-token"}
  );
});

test("readKvConfig returns undefined when either variable is missing", () => {
  assert.equal(readKvConfig({}), undefined);
  assert.equal(readKvConfig({KV_REST_API_URL: "https://example-kv.upstash.io"}), undefined);
  assert.equal(readKvConfig({KV_REST_API_TOKEN: "test-token"}), undefined);
});

test("readKvConfig returns undefined when either variable is blank", () => {
  assert.equal(
    readKvConfig({KV_REST_API_URL: "   ", KV_REST_API_TOKEN: "test-token"}),
    undefined
  );
  assert.equal(
    readKvConfig({KV_REST_API_URL: "https://example-kv.upstash.io", KV_REST_API_TOKEN: ""}),
    undefined
  );
});
