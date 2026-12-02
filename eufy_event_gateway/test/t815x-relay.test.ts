/** Synthetic PPCS relay peers: finite negotiation, byte order and foreign/stale reply rejection. */
import assert from "node:assert/strict";
import test from "node:test";
import { T815xRelay, type RelayAddress, type LteLookupStage } from "../src/stream/t815x-relay.js";
import { isT815xLteCamera } from "../src/provider/t815x-profile.js";

const server = { host: "198.51.100.10", port: 32100 };
const relay = { host: "203.0.113.20", port: 32100 };
const allocated = { ...relay, port: 32101 };
const did = Buffer.alloc(20, 7);
const other = { host: "203.0.113.99", port: 32100 };
const main = {}, probe = {};

function packet(opcode: number, body = Buffer.alloc(0)): Buffer {
  const header = Buffer.from([0xf1, opcode, 0, 0]); header.writeUInt16BE(body.length, 2);
  return Buffer.concat([header, body]);
}
function address(value: RelayAddress): Buffer {
  const bytes = Buffer.alloc(16); bytes.writeUInt16BE(2); bytes.writeUInt16LE(value.port, 2);
  value.host.split(".").reverse().forEach((octet, i) => { bytes[4 + i] = Number(octet); });
  return bytes;
}
function list(values = [relay]): Buffer {
  return packet(0x69, Buffer.concat([Buffer.from([values.length, 0, 0, 0]), ...values.map(address)]));
}
function fixture() {
  let now = 0;
  const sent: { opcode: number; body: Buffer; target: RelayAddress; lane: object }[] = [];
  const stages: LteLookupStage[] = [];
  const instance = new T815xRelay(did, "synthetic-dsk", main,
    (opcode, body, target, lane) => sent.push({ opcode, body: Buffer.from(body), target, lane }),
    stage => stages.push(stage), () => now);
  instance.setLookupServers([server]);
  const advance = (milliseconds: number) => { now += milliseconds; instance.tick(); };
  const receive = (p: Buffer, from = server, lane = main) => instance.receive(p, from, lane);
  const accepted = () => { receive(packet(0x21, Buffer.from([0])), server, probe); advance(3000); };
  return { instance, sent, stages, advance, receive, accepted };
}

test("relay admission is restricted to the four exact LTE models and numeric type", () => {
  for (const model of ["T8150", "T8151", "T8152", "T8153"]) {
    assert.equal(isT815xLteCamera({ model, deviceType: 110 }), true);
    assert.equal(isT815xLteCamera({ model, deviceType: 111 }), false);
  }
  for (const model of ["T8151-X", "T8154", "T8171", "unknown"]) assert.equal(isT815xLteCamera({ model, deviceType: 110 }), false);
});

test("only a valid accepted rendezvous request starts the delayed, bounded fallback", () => {
  const f = fixture();
  f.receive(packet(0x21, Buffer.from([0])), other);
  f.receive(packet(0x21, Buffer.from([1])));
  const malformed = packet(0x21, Buffer.from([0])); malformed[3] = 2; f.receive(malformed);
  f.advance(10000); assert.equal(f.sent.length, 0);
  f.receive(packet(0x21, Buffer.from([0])));
  f.advance(2999); assert.equal(f.sent.length, 0);
  f.advance(1); assert.equal(f.sent.length, 1);
  assert.equal(f.sent[0]!.opcode, 0x6a);
  assert.equal(f.sent[0]!.lane, main);
  assert.deepEqual(f.sent[0]!.body, Buffer.concat([did, Buffer.from("synthetic-dsk"), Buffer.alloc(4)]));
  for (let tick = 0; tick < 30; tick++) f.advance(1000);
  assert.equal(f.sent.length, 16, "one list send per tick, capped inside the 20s lookup budget");
  assert.equal(f.stages.at(-1), "exhausted");
  f.receive(list()); f.advance(100000);
  assert.equal(f.sent.length, 16);
  assert.equal(f.instance.counts.list_sent, 16);
  assert.equal(f.instance.counts.list_rejected_stage, 1);
});

test("hello retransmits each tick and accepts a framed RLY_HELLO_ACK of any length from a listed relay", () => {
  const f = fixture(); f.accepted(); f.receive(list());
  f.advance(500); f.advance(500);
  assert.equal(f.sent.filter(p => p.opcode === 0x70).length, 2);
  f.receive(packet(0x71, Buffer.alloc(4)), other);
  f.receive(packet(0x71, Buffer.alloc(4)), relay, probe);
  assert.equal(f.instance.counts.hello_rejected_source, 1);
  assert.equal(f.instance.counts.hello_rejected_lane, 1);
  f.receive(packet(0x71, Buffer.alloc(4)), relay);
  assert.equal(f.sent.at(-1)!.opcode, 0x72);
  assert.equal(f.instance.counts.hello_ack, 1);
  f.receive(packet(0x71), relay);
  assert.equal(f.instance.counts.hello_rejected_stage, 1);
});

test("RLY_TO keeps working after the client path is exhausted and refreshes with each new handle", () => {
  const f = fixture(); f.accepted();
  for (let tick = 0; tick < 30; tick++) f.advance(1000);
  assert.equal(f.stages.at(-1), "exhausted");
  const before = f.sent.length;
  const advertise = (handle: number, lane = probe) => {
    const body = Buffer.concat([address(allocated), Buffer.alloc(4)]); body.writeUInt32BE(handle, 16);
    f.receive(packet(0x82, body), server, lane);
  };
  advertise(0x0a0b0c0d);
  const first = f.sent.slice(before);
  assert.equal(first.length, 4);
  for (const sent of first) assert.deepEqual(sent.body.subarray(0, 4), Buffer.from([0x0a, 0x0b, 0x0c, 0x0d]));
  advertise(0x01010101);
  assert.equal(f.sent.length, before + 4, "a repeat within one second is throttled");
  assert.equal(f.instance.counts.rly_to_throttled, 1);
  f.advance(1000); const mid = f.sent.length;
  advertise(0x01010101);
  const refresh = f.sent.slice(mid);
  assert.equal(refresh.length, 4);
  for (const sent of refresh) {
    assert.equal(sent.opcode, 0x83); assert.equal(sent.lane, probe); assert.deepEqual(sent.target, allocated);
    assert.deepEqual(sent.body.subarray(0, 4), Buffer.from([1, 1, 1, 1]));
  }
  for (let round = 0; round < 40; round++) { f.advance(1000); advertise(round); }
  assert.equal(f.instance.counts.rly_to_refresh, 20, "refreshes per endpoint/socket are capped");
  assert.equal(f.instance.counts.rly_to_new, 1);
  assert.equal(f.stages.filter(stage => stage === "relay_advertised").length, 1);
  assert.equal(f.receive(packet(0x84, did), allocated, probe), true);
  assert.equal(f.instance.counts.rly_rdy, 1);
});

test("RLY_TO and RLY_RDY rejections are counted by fixed reason", () => {
  const f = fixture();
  const advertisement = packet(0x82, Buffer.concat([address(allocated), Buffer.from([1, 2, 3, 4])]));
  f.receive(advertisement);
  f.receive(packet(0x21, Buffer.from([0])));
  f.receive(advertisement, other);
  f.receive(packet(0x82, Buffer.alloc(3)));
  for (let i = 0; i < 5; i++) {
    f.receive(packet(0x82, Buffer.concat([address({ ...relay, port: 33000 + i }), Buffer.alloc(4)])));
  }
  f.receive(packet(0x84, Buffer.alloc(20)), allocated);
  f.receive(packet(0x84, did), other);
  f.receive(packet(0x84, Buffer.alloc(3)), allocated);
  const counts = f.instance.counts;
  assert.equal(counts.rly_to_rejected_unaccepted, 1);
  assert.equal(counts.rly_to_rejected_source, 1);
  assert.equal(counts.rly_to_rejected_malformed, 1);
  assert.equal(counts.rly_to_new, 4);
  assert.equal(counts.rly_to_rejected_limit, 1);
  assert.equal(counts.rly_rdy_rejected_did, 1);
  assert.equal(counts.rly_rdy_rejected_source, 1);
  assert.equal(counts.rly_rdy_rejected_malformed, 1);
  assert.ok(counts.unknown_source_replies >= 2);
});

test("the summary line has fixed counter names and no endpoints, DIDs, handles or keys", () => {
  const f = fixture(); f.accepted(); f.receive(list());
  f.receive(packet(0x82, Buffer.concat([address(allocated), Buffer.from([0xde, 0xad, 0xbe, 0xef])])));
  const line = f.instance.summary();
  assert.match(line, /^client_stage=hello( [a-z_]+=\d+)+$/);
  for (const secret of [server.host, relay.host, "synthetic-dsk", "deadbeef", did.toString("hex")]) assert.equal(line.includes(secret), false);
  assert.match(line, / hello_sent=1 /); assert.match(line, / rly_pkt_sent=4 /); assert.match(line, / list_relays=1 /);
});

test("relay list, hello, port allocation and request validate stage, sender and lane", () => {
  const f = fixture(); f.accepted();
  f.receive(list(), other); f.receive(list(), server, probe);
  f.receive(list().subarray(0, 10));
  assert.deepEqual(f.sent.map(p => p.opcode), [0x6a]);
  f.receive(list());
  assert.equal(f.sent.at(-1)!.opcode, 0x70);
  f.receive(packet(0x71), other); f.receive(packet(0x71), relay, probe);
  assert.equal(f.sent.length, 2);
  f.receive(packet(0x71), relay);
  assert.equal(f.sent.at(-1)!.opcode, 0x72);
  const allocation = Buffer.alloc(6); allocation.writeUInt32BE(0x01020304); allocation.writeUInt16BE(allocated.port, 4);
  f.receive(packet(0x73, allocation), other);
  f.receive(packet(0x73, Buffer.alloc(1)), relay);
  assert.equal(f.sent.length, 3);
  f.receive(packet(0x73, allocation), relay);
  const request = f.sent.at(-1)!;
  assert.equal(request.opcode, 0x80);
  assert.deepEqual(request.body.subarray(0, 20), did);
  assert.deepEqual(request.body.subarray(20, 36), address(allocated));
  assert.deepEqual(request.body.subarray(36), Buffer.from([1, 2, 3, 4]));
  assert.equal(f.receive(packet(0x84, Buffer.alloc(20)), allocated), false);
  assert.equal(f.receive(packet(0x84, did), other), false);
  assert.equal(f.receive(packet(0x84, did), allocated, probe), false);
  assert.equal(f.receive(packet(0x84, did), allocated), true);
  f.instance.close(); const count = f.sent.length;
  f.receive(list()); f.receive(packet(0x84, did), allocated); f.advance(10000);
  assert.equal(f.sent.length, count);
});

test("RLY_TO registers four client packets on its socket instead of probing it as a direct camera", () => {
  const f = fixture();
  const advertisement = packet(0x82, Buffer.concat([address(allocated), Buffer.from([1, 2, 3, 4])]));
  f.receive(advertisement); assert.equal(f.sent.length, 0);
  f.receive(packet(0x21, Buffer.from([0])));
  f.receive(advertisement, other, probe); assert.equal(f.sent.length, 0);
  f.receive(advertisement, server, probe);
  assert.equal(f.sent.length, 4);
  for (const sent of f.sent) {
    assert.equal(sent.opcode, 0x83); assert.equal(sent.lane, probe);
    assert.deepEqual(sent.target, allocated);
    assert.deepEqual(sent.body, Buffer.concat([Buffer.from([1, 2, 3, 4]), did, Buffer.alloc(4)]));
  }
  f.receive(advertisement, server, probe); assert.equal(f.sent.length, 4);
  assert.equal(f.receive(packet(0x84, did), allocated, main), false);
  assert.equal(f.receive(packet(0x84, did), allocated, probe), true);
});

test("bounds advertised relay endpoints and rejects unusable, truncated or oversized lists", () => {
  const f = fixture(); f.accepted();
  f.receive(list([{ host: "0.0.0.0", port: 1 }]));
  f.receive(list([{ host: "127.0.0.1", port: 1 }]));
  f.receive(list([{ host: "224.0.0.1", port: 1 }]));
  f.receive(list([{ ...relay, port: 0 }]));
  assert.equal(f.sent.length, 1);
  f.receive(list(Array.from({ length: 5 }, (_, i) => ({ ...relay, port: 32000 + i }))));
  assert.equal(f.sent.filter(p => p.opcode === 0x70).length, 4);
});

for (const phase of ["waiting", "list", "hello", "port", "request"] as const) {
  test(`cancellation at ${phase} prevents all subsequent relay traffic`, () => {
    const f = fixture();
    if (phase !== "waiting") f.accepted();
    if (["hello", "port", "request"].includes(phase)) f.receive(list());
    if (["port", "request"].includes(phase)) f.receive(packet(0x71), relay);
    if (phase === "request") { const body = Buffer.alloc(6); body.writeUInt16BE(32101, 4); f.receive(packet(0x73, body), relay); }
    f.instance.close(); const before = f.sent.length;
    f.advance(100000); f.receive(list()); f.receive(packet(0x21, Buffer.from([0])));
    assert.equal(f.sent.length, before);
  });
}
