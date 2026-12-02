/**
 * Bounded PPCS relay negotiation for the standalone T815x media trial.
 * The session lends one socket, its tick and monotonic clock. This object owns
 * no timers or sockets. Packet layouts describe the wire protocol; no reference
 * implementation code is embedded here. All destinations originate in pinned
 * rendezvous replies and all observations are closed stage names/counts.
 *
 * Two relay paths run side by side until the session closes or its lookup
 * deadline expires:
 * - the client-initiated path (list, hello, port, request) retransmits once per
 *   lookup tick, with a per-stage send cap that fits inside the lookup budget;
 * - the server-advertised path answers each validated RLY_TO with client
 *   registration packets carrying that advertisement's handle, rate-limited per
 *   endpoint/socket. Exhausting the client path does not stop this path.
 */
import { isIP } from "node:net";

export interface RelayAddress { readonly host: string; readonly port: number }
type Stage = "waiting" | "list" | "hello" | "port" | "request" | "exhausted" | "closed";
export type LteLookupStage = Stage | "lookup_accepted" | "lookup_rejected" | "relay_advertised" | "relay_ready";
const MAX_DESTINATIONS = 4;
/** One send per 1s tick; 16 covers the rest of the 20s lookup deadline after the 3s delay. */
const MAX_STAGE_SENDS = 16;
const REGISTRATION_COPIES = 4;
const REGISTRATION_REFRESH_MILLISECONDS = 1000;
const MAX_REGISTRATION_REFRESHES = 20;

/** Fixed counter names only: no endpoints, DIDs, serials, handles or keys. */
const COUNTERS = [
  "lookup_ack_ok", "lookup_ack_rejected", "lookup_ack_foreign",
  "list_sent", "list_reply", "list_relays", "list_rejected_source", "list_rejected_lane", "list_rejected_stage", "list_rejected_malformed", "list_rejected_unusable",
  "hello_sent", "hello_ack", "hello_rejected_source", "hello_rejected_lane", "hello_rejected_stage",
  "port_sent", "port_ack", "port_rejected_source", "port_rejected_lane", "port_rejected_stage", "port_rejected_malformed",
  "request_sent", "request_ack", "request_ack_foreign",
  "rly_to", "rly_to_new", "rly_to_refresh", "rly_to_throttled", "rly_to_rejected_unaccepted", "rly_to_rejected_source", "rly_to_rejected_malformed", "rly_to_rejected_limit",
  "rly_pkt_sent",
  "rly_rdy", "rly_rdy_rejected_did", "rly_rdy_rejected_source", "rly_rdy_rejected_malformed",
  "relay_source_replies", "unknown_source_replies",
] as const;
export type RelayCounter = typeof COUNTERS[number];

function same(a: RelayAddress, b: RelayAddress): boolean { return a.host === b.host && a.port === b.port; }
function usable(a: RelayAddress): boolean {
  const first = Number(a.host.split(".")[0]);
  return isIP(a.host) === 4 && first > 0 && first < 224 && first !== 127
    && Number.isInteger(a.port) && a.port > 0 && a.port <= 65535;
}

/** PPCS sockaddr: 16 bytes, family BE, UDP port LE, IPv4 octets reversed. */
function addressBytes(address: RelayAddress): Buffer {
  const bytes = Buffer.alloc(16);
  bytes.writeUInt16BE(2); bytes.writeUInt16LE(address.port, 2);
  bytes.set(address.host.split(".").map(Number).reverse(), 4);
  return bytes;
}
function readAddress(bytes: Buffer, offset: number): RelayAddress {
  return { host: [...bytes.subarray(offset + 4, offset + 8)].reverse().join("."), port: bytes.readUInt16LE(offset + 2) };
}

interface Registration<Lane> { readonly address: RelayAddress; readonly lane: Lane; lastAt: number; refreshes: number }

/** One explicit session's relay state; closed state never restarts. */
export class T815xRelay<Lane> {
  #stage: Stage = "waiting";
  #acceptedAt: number | null = null;
  #rejectionLogged = false;
  #sent = 0;
  #lastSend = -Infinity;
  #relays: RelayAddress[] = [];
  #via: RelayAddress | null = null;
  #control: RelayAddress | null = null;
  #mark = 0;
  #registrations: Registration<Lane>[] = [];
  #lookupServers: RelayAddress[] = [];
  readonly #counts = Object.fromEntries(COUNTERS.map(name => [name, 0])) as Record<RelayCounter, number>;
  readonly stats = { accepted: false, sent: 0, advertised: 0, selected: false };

  constructor(
    private readonly did: Buffer,
    private readonly dsk: string,
    private readonly lane: Lane,
    private readonly send: (opcode: number, payload: Buffer, address: RelayAddress, lane: Lane) => void,
    private readonly report: (stage: LteLookupStage) => void,
    private readonly now: () => number = () => performance.now(),
  ) {}

  /** Read-only copy of the fixed diagnostic counters. */
  get counts(): Readonly<Record<RelayCounter, number>> { return { ...this.#counts }; }

  /** One privacy-safe line body: the last client-path stage plus fixed counters. */
  summary(): string {
    return `client_stage=${this.#stage} ${COUNTERS.map(name => `${name}=${this.#counts[name]}`).join(" ")}`;
  }

  /** Only resolved current-inventory rendezvous endpoints may authorize relay destinations. */
  setLookupServers(servers: readonly RelayAddress[]): void {
    if (this.#stage !== "closed") this.#lookupServers = servers.filter(usable).slice(0, 8);
  }
  fromLookupServer(source: RelayAddress): boolean { return this.#lookupServers.some(server => same(server, source)); }

  /** Borrow the existing 1s lookup tick; capped sends per stage, no reconnect loop. */
  tick(): void {
    if (this.#stage === "waiting" && this.#acceptedAt !== null && this.now() - this.#acceptedAt >= 3000) this.#advance("list");
    if (["waiting", "closed", "exhausted"].includes(this.#stage) || this.now() - this.#lastSend < 1000) return;
    if (this.#sent >= MAX_STAGE_SENDS) { this.#advance("exhausted"); return; }
    this.#sent++; this.#lastSend = this.now();
    if (this.#stage === "list") {
      const body = Buffer.concat([this.did, Buffer.from(this.dsk), Buffer.alloc(4)]);
      for (const server of this.#lookupServers) { this.#counts.list_sent++; this.#transmit(0x6a, body, server, this.lane); }
    } else if (this.#stage === "hello") {
      for (const relay of this.#relays) { this.#counts.hello_sent++; this.#transmit(0x70, Buffer.alloc(0), relay, this.lane); }
    } else if (this.#stage === "port" && this.#control) {
      this.#counts.port_sent++; this.#transmit(0x72, Buffer.alloc(0), this.#control, this.lane);
    } else if (this.#stage === "request" && this.#via) {
      const mark = Buffer.alloc(4); mark.writeUInt32BE(this.#mark);
      const body = Buffer.concat([this.did, addressBytes(this.#via), mark]);
      for (const server of this.#lookupServers) { this.#counts.request_sent++; this.#transmit(0x80, body, server, this.lane); }
    }
  }

  /**
   * Handle relay opcodes exclusively; true means a validated RLY_RDY may win.
   * Frame length is checked before every field. Replies must belong to the
   * current stage, advertised endpoint and socket, and RLY_RDY must name our DID.
   */
  receive(packet: Buffer, source: RelayAddress, lane: Lane): boolean {
    if (this.#stage === "closed" || packet.length < 4 || packet[0] !== 0xf1
      || packet.readUInt16BE(2) !== packet.length - 4) return false;
    const opcode = packet[1]!;
    const fromServer = this.fromLookupServer(source);
    if (opcode >= 0x69 && opcode <= 0x84) {
      if (this.#relays.some(relay => same(relay, source)) || this.#control && same(this.#control, source)
        || this.#via && same(this.#via, source) || this.#registrations.some(entry => same(entry.address, source))) this.#counts.relay_source_replies++;
      else if (!fromServer) this.#counts.unknown_source_replies++;
    }
    if (opcode === 0x21) {
      if (!fromServer || packet.length < 5) { this.#counts.lookup_ack_foreign++; return false; }
      if (packet[4] !== 0) {
        this.#counts.lookup_ack_rejected++;
        if (!this.#rejectionLogged) { this.#rejectionLogged = true; this.report("lookup_rejected"); }
      } else {
        this.#counts.lookup_ack_ok++;
        if (this.#acceptedAt === null) { this.#acceptedAt = this.now(); this.stats.accepted = true; this.report("lookup_accepted"); }
      }
    } else if (opcode === 0x69) {
      if (!fromServer) { this.#counts.list_rejected_source++; return false; }
      if (lane !== this.lane) { this.#counts.list_rejected_lane++; return false; }
      if (this.#stage !== "list") { this.#counts.list_rejected_stage++; return false; }
      const count = packet.length >= 8 ? packet[4]! : 0;
      if (!count || count > 32 || packet.length !== 8 + count * 16) { this.#counts.list_rejected_malformed++; return false; }
      const addresses = Array.from({ length: count }, (_, i) => readAddress(packet, 8 + i * 16));
      this.#relays = addresses.filter(usable).filter((a, i, valid) => valid.findIndex(b => same(a, b)) === i).slice(0, MAX_DESTINATIONS);
      if (!this.#relays.length) { this.#counts.list_rejected_unusable++; return false; }
      this.#counts.list_reply++; this.#counts.list_relays = this.#relays.length;
      this.#advance("hello"); this.tick();
    } else if (opcode === 0x71) {
      // References parse no RLY_HELLO_ACK body, so any framed length is accepted from a listed relay.
      if (!this.#relays.some(address => same(address, source))) { this.#counts.hello_rejected_source++; return false; }
      if (lane !== this.lane) { this.#counts.hello_rejected_lane++; return false; }
      if (this.#stage !== "hello") { this.#counts.hello_rejected_stage++; return false; }
      this.#counts.hello_ack++;
      this.#control = source; this.#advance("port"); this.tick();
    } else if (opcode === 0x73) {
      if (!this.#control || !same(source, this.#control)) { this.#counts.port_rejected_source++; return false; }
      if (lane !== this.lane) { this.#counts.port_rejected_lane++; return false; }
      if (this.#stage !== "port") { this.#counts.port_rejected_stage++; return false; }
      const via = packet.length === 10 ? { host: source.host, port: packet.readUInt16BE(8) } : null;
      if (!via || !usable(via)) { this.#counts.port_rejected_malformed++; return false; }
      this.#counts.port_ack++;
      this.#via = via; this.#mark = packet.readUInt32BE(4); this.#advance("request"); this.tick();
    } else if (opcode === 0x81) {
      if (fromServer) this.#counts.request_ack++; else this.#counts.request_ack_foreign++;
    } else if (opcode === 0x82) {
      this.#counts.rly_to++;
      if (this.#acceptedAt === null) { this.#counts.rly_to_rejected_unaccepted++; return false; }
      if (!fromServer) { this.#counts.rly_to_rejected_source++; return false; }
      // RLY_TO supplies sockaddr followed by a BE handle. It is not a direct CAM_CHECK target.
      const address = packet.length === 24 ? readAddress(packet, 4) : null;
      if (!address || !usable(address)) { this.#counts.rly_to_rejected_malformed++; return false; }
      this.#register(address, lane, packet.readUInt32BE(20));
    } else if (opcode === 0x84) {
      if (packet.length !== 24) { this.#counts.rly_rdy_rejected_malformed++; return false; }
      if (!packet.subarray(4).equals(this.did)) { this.#counts.rly_rdy_rejected_did++; return false; }
      // A request can yield RLY_RDY directly, or a server may advertise RLY_TO first.
      const requested = lane === this.lane && this.#stage === "request" && this.#via && same(source, this.#via);
      const registered = this.#registrations.some(entry => entry.lane === lane && same(entry.address, source));
      if (!requested && !registered) { this.#counts.rly_rdy_rejected_source++; return false; }
      this.#counts.rly_rdy++;
      this.stats.selected = true; this.report("relay_ready"); return true;
    }
    return false;
  }

  /** Retire negotiation on direct/relay selection or cancellation; counters remain readable. */
  close(): void {
    this.#stage = "closed"; this.#lookupServers = []; this.#relays = []; this.#registrations = [];
  }

  /** Register a new endpoint/socket once, then refresh it with each later handle at most once a second. */
  #register(address: RelayAddress, lane: Lane, handle: number): void {
    const existing = this.#registrations.find(entry => entry.lane === lane && same(entry.address, address));
    const at = this.now();
    if (existing) {
      if (existing.refreshes >= MAX_REGISTRATION_REFRESHES || at - existing.lastAt < REGISTRATION_REFRESH_MILLISECONDS) {
        this.#counts.rly_to_throttled++; return;
      }
      existing.refreshes++; existing.lastAt = at; this.#counts.rly_to_refresh++;
    } else {
      if (this.#registrations.length >= MAX_DESTINATIONS) { this.#counts.rly_to_rejected_limit++; return; }
      this.#registrations.push({ address, lane, lastAt: at, refreshes: 0 });
      this.#counts.rly_to_new++; this.stats.advertised++;
      this.report("relay_advertised");
    }
    // Client-role packets carry the advertisement's own handle (role byte 0, padding).
    const body = Buffer.alloc(28); body.writeUInt32BE(handle); this.did.copy(body, 4);
    for (let copy = 0; copy < REGISTRATION_COPIES; copy++) { this.#counts.rly_pkt_sent++; this.#transmit(0x83, body, address, lane); }
  }
  #advance(stage: Stage): void {
    this.#stage = stage; this.#sent = 0; this.#lastSend = -Infinity; this.report(stage);
  }
  #transmit(opcode: number, body: Buffer, address: RelayAddress, lane: Lane): void {
    this.stats.sent++; this.send(opcode, body, address, lane);
  }
}
