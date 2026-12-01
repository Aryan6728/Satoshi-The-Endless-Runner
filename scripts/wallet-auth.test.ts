import assert from "node:assert/strict";
import test from "node:test";
import { parseEvmChainId, QORE_EVM_TESTNET } from "../src/game/wallet-auth.ts";

test("diana testnet chain id is 9800, hex 0x2648", () => {
  assert.equal(parseEvmChainId("0x2648"), QORE_EVM_TESTNET);
  assert.equal(parseEvmChainId(9800), 9800);
  assert.equal(parseEvmChainId("9800"), 9800);
  assert.equal(parseEvmChainId("0x2649"), 9801);
  assert.equal(parseEvmChainId(""), null);
  assert.equal(parseEvmChainId(null), null);
});
