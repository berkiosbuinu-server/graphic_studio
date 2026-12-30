import test from "node:test";
import assert from "node:assert/strict";
import { createSnapshot, diffSnapshots, reconcileChanges, createMemoryQueue, createSyncClient } from "../sync-core.mjs";

const snap = (value) => createSnapshot({ workbookId: "wb-1",
  sheets: [{ name: "Ventes", address: "Ventes!A1:B2", values: [["Article", "Total"], ["Stylo", value]],
    formulas: [["", ""], ["", ""]] }] });

test("diffSnapshots identifies cell edits with A1 addresses", () => {
  const changes = diffSnapshots(snap(10), snap(15));
  assert.equal(changes.length, 1);
  assert.equal(changes[0].address, "B2");
  assert.equal(changes[0].before, 10);
  assert.equal(changes[0].after, 15);
});

test("reconcileChanges detects concurrent edits to the same cell", () => {
  const result = reconcileChanges(snap(10), snap(20), snap(30));
  assert.equal(result.conflicts.length, 1);
  assert.equal(result.conflicts[0].reason, "same-cell-edited-concurrently");
});

test("offline writes are queued and removed after successful flush", async () => {
  const queue = createMemoryQueue();
  let online = false;
  const client = createSyncClient({ baseUrl: "https://server.example", token: "t", deviceId: "pc-1", queue,
    transport: async req => {
      if (!online) return { status: 503, data: { error: { message: "offline" } } };
      return { status: 200, data: { accepted: true, path: req.url } };
    } });
  const pushed = await client.push({ workbookId: "wb-1", baseVersion: 1, changes: [{ address: "B2", after: 15 }] });
  assert.equal(pushed.queued, true);
  assert.equal(queue.list().length, 1);
  online = true;
  const flushed = await client.flush();
  assert.equal(flushed.length, 1);
  assert.equal(queue.list().length, 0);
});

test("snapshots from different workbooks cannot be compared", () => {
  const other = createSnapshot({ workbookId: "wb-2", sheets: [] });
  assert.throws(() => diffSnapshots(snap(1), other), /même classeur/);
});
