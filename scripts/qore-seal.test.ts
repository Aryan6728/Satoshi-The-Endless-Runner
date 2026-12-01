import assert from "node:assert/strict";
import test from "node:test";
import { encodeMsgSend, memoForRun } from "../src/game/qore-seal.ts";

function readVarint(buf: Uint8Array, at: number): [number, number] {
  let value = 0;
  let shift = 0;
  let i = at;
  while (i < buf.length) {
    const byte = buf[i];
    i += 1;
    value |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) return [value, i];
    shift += 7;
  }
  throw new Error("truncated varint");
}

function readFields(buf: Uint8Array): Map<number, Uint8Array[]> {
  const fields = new Map<number, Uint8Array[]>();
  let i = 0;
  while (i < buf.length) {
    const [tag, next] = readVarint(buf, i);
    i = next;
    const field = tag >> 3;
    const wire = tag & 7;
    assert.equal(wire, 2);
    const [len, start] = readVarint(buf, i);
    const value = buf.slice(start, start + len);
    i = start + len;
    const list = fields.get(field) ?? [];
    list.push(value);
    fields.set(field, list);
  }
  return fields;
}

function text(bytes: Uint8Array) {
  return new TextDecoder().decode(bytes);
}

test("memo keeps the score and stays inside the chain limit", () => {
  assert.equal(memoForRun(1200.9, 340.2, "Genesis!!"), "satoshi score=1200 meters=340 level=Genesis");
  assert.ok(memoForRun(1, 1, "x".repeat(80)).length <= 256);
});

test("MsgSend protobuf has from, to, and one uqor coin", () => {
  const fields = readFields(encodeMsgSend("qor1abc", "qor1abc", "uqor", "1"));
  assert.equal(text(fields.get(1)![0]), "qor1abc");
  assert.equal(text(fields.get(2)![0]), "qor1abc");
  const coin = readFields(fields.get(3)![0]);
  assert.equal(text(coin.get(1)![0]), "uqor");
  assert.equal(text(coin.get(2)![0]), "1");
});
