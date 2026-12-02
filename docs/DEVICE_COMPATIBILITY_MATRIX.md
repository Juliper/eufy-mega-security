# Device compatibility matrix

This is the current evidence ledger for device and HomeBase combinations. It
separates gateway implementation from hardware verification. A supported path
still needs a matching developer or community test before we call that physical
combination confirmed.

The much larger, property-level reference lives in
`eufy_event_gateway/device_catalogue/`. It is organised as one JSON file per
device and includes external declarations, commands, hardware features, selectable
values, aliases, conflicts, and evidence. This document stays focused on what
the gateway has actually implemented or confirmed on hardware.

Version fields use the Eufy Mega Security app and Home Assistant integration
version. Home Assistant Core is included when it was recorded. Raw logs,
serials, credentials, snapshots, and videos stay outside the repository.

## Status values

| Status | Meaning |
| --- | --- |
| `confirmed` | The capability worked on the stated hardware topology. |
| `implemented` | The gateway path exists, but this topology still needs hardware confirmation. |
| `partial` | Some part of the capability works, with a documented limitation. |
| `unverified` | No reliable hardware result is recorded yet. |
| `unsupported` | The gateway deliberately does not expose this capability. |

## HomeBases

| Device | Eufy model and type | Discovery | Controls | Camera route | Evidence |
| --- | --- | --- | --- | --- | --- |
| HomeBase 2 | T8010, type 0 | `confirmed` | `unsupported` | `implemented` | Read-only configured and effective mode checks are implemented for reporter testing. Writes remain disabled. |
| HomeBase 3 S380 | T8030, type 18 | `confirmed` | `partial` | `confirmed` | Developer and community tests. eMMC and HDD capacity, free space and healthy status, guard mode, alarm panel, alarm tone, prompt volume 1 to 26, and siren start and stop are confirmed. Alarm-volume readback and readable siren state remain unconfirmed. |
| HomeBase Professional S1 | T9000, type 27 | `confirmed` | `unsupported` | `partial` | Community reports. Inventory works, but child-camera PPCS lookup remains unresolved across installations that receive no candidates or candidates that never answer. |

## Cameras

| Marketing model | Eufy model and type | HomeBase 2 | HomeBase 3 | T9000 | Direct | Current capability notes |
| --- | --- | --- | --- | --- | --- | --- |
| EufyCam 2C | T8113-Z, type 8 | `unverified` | `confirmed` | `unverified` | `unverified` | Discovery, motion and person events, snapshots, live video, motion detection control, and camera siren control confirmed by developer testing. A local camera accepted a five-second siren duration and explicit stop. |
| EufyCam 2C Pro | T8142-Z, type 15 | `confirmed` | `unverified` | `unverified` | `unverified` | Discovery, snapshots, and live video confirmed. Events need focused testing. |
| Wired Cam C31 | T817L, type 10031 | `unverified` | `confirmed` | `unverified` | `partial` | HomeBase 3 live video, snapshots, motion detection, siren, night vision, presets, AI tracking and cruise are confirmed. Exact standalone T817L also has verified presets, tracking, cruise, manual light and SD event playback through Home Assistant with complete H.264/AAC decoding and seeking. Standalone enablement, motion, recorded-audio and night-mode settings also pass fresh readback through Home Assistant. Auto, Medium and High quality controls are verified, with short decoded 720p/1080p captures. The optional ten-second continuous preview has verified local video/audio/seeking. A separate v0.1.275 report confirms video, sound and seeking after enabling Live Audio. Full continuous browsing, remaining controls, recorded-audio effects and long-view stability remain unavailable or unconfirmed. T817L121 is not covered by the standalone evidence. Battery-shaped fields are suppressed. |
| 4G LTE Cam S330 | T86P2, type 111 | `unverified` | `unverified` | `unverified` | `partial` | Discovery, motion delivery, clean retained startup JPEGs and a parsed person push are confirmed. The v0.1.275 report has severely corrupted H.265 live video and failed event-picture decoding. Other event families, battery reads, controls and T86P2121 remain unconfirmed. |
| eufyCam S330 | T8160, type 19 | `unverified` | `confirmed` | `unverified` | `unverified` | Discovery, sensors, retained images, and live video confirmed. |
| eufyCam S300 / 3C | T8161, type 23 | `unverified` | `confirmed` | `partial` | `unverified` | HomeBase 3 discovery, person events, and live video confirmed. T9000 discovery and retained snapshots confirmed, live video blocked at PPCS lookup. |
| eufyCam S3 Pro | T8162, type 26 | `unverified` | `partial` | `partial` | `unverified` | HomeBase 3 discovery, snapshots, H.265 live video, motion and person events are reporter-confirmed. T9000 discovery, person, pet, vehicle, and retained snapshots confirmed, with T9000 live video unresolved. Event-image decoding and a meaningful signal value remain unconfirmed. Home Assistant likely needs direct UDP reachability to the HomeBase, inferred from the PPCS transport and one reporter's VLAN result. |
| SoloCam C20 | T8134, type 63 | `unverified` | `confirmed` | `unverified` | `unverified` | Discovery, motion, person, and live video community-confirmed. Battery and event images need separate confirmation. |
| SoloCam E30 | T8171, type 88 | `unverified` | `partial` | `unverified` | `confirmed` | Standalone discovery, motion and person events, snapshots, H.264 video with AAC, Home Assistant HLS, motion detection, recorded-audio control, AI tracking and preset movement are hardware-confirmed on firmware 1.2.1.6. Fixed live-view quality choices produce 720p, 1080p and 2K video. Automatic quality was restored. Infrared modes are 3 Infrared on, 1 Infrared and 0 Off. Standalone SD event playback through Home Assistant supports audio and silent clips with seeking. Presets preserve saved slots and move during continuous live video. On HomeBase 3, discovery, runtime name refresh, fresh snapshots, live H.264/AAC and infrared writes are verified. Actual Home Assistant HLS delivered 40 seconds of decodable 2K video and audio without integration reload. Restoring automatic infrared required a retry. HomeBase saved event listing, complete H.264/AAC playback and signed Home Assistant playback with seeking are verified. Listing examines the first one hundred station events per day and filters completed clips owned by this camera. HomeBase preset discovery, movement to both saved target scenes and default return are verified while preserving the saved slots during continuous live video. Tracking, motion, quality and recorded-audio controls and other app settings still need gateway hardware tests. |
| SoloCam S230 / S40 | T8124, type 62 | `unverified` | `confirmed` | `unverified` | `unverified` | Discovery and live video confirmed. Events and fresh snapshots need focused confirmation. |
| 4G LTE Starlight Camera S230 | T8151, type 110 | `unverified` | `unverified` | `unverified` | `partial` | Reporter confirms admission, Home Assistant entities, motion pushes and battery reads on the t8151-support branch, gateway v0.1.255, shared guest account, German LTE and HA OS/Raspberry Pi 4 aarch64. An awake-camera session delivered H.264 and counted audio frames; presumed-idle attempts fail at PPCS lookup before media start. On the v0.1.286 rebase (2 December 2026) idle live view still failed: the relay trial reached `hello` with no reply and no camera was reached. Person events, snapshots and reliable idle-camera live view remain unverified. Evidence does not cover T8150/T8152/T8153. See the investigation below. |
| SoloCam S340 | T8170, type 48 | `unverified` | `unverified` | `partial` | `unverified` | T9000 discovery, person events, and retained snapshots confirmed. Live video unresolved. |
| eufyCam S4 | T8172, type 89 | `unverified` | `confirmed` | `partial` | `unverified` | HomeBase 3 discovery, motion, person and vehicle events, fresh snapshots, and live video confirmed. T9000 media remains blocked at PPCS lookup. |
| Solar Wall Light Cam S120 | T81A0, type 10005 | `unverified` | `confirmed` | `unverified` | `confirmed` | Discovery, sensors, motion, retained snapshots, and live video confirmed. Fresh capture can still time out. |
| Floodlight Cam E 2K | T8422, type 37 | `unverified` | `unverified` | `unverified` | `unverified` | Exact direct identity admitted for testing in v0.1.196 after two v0.1.194 diagnostic rows showed a ready route but rejected camera admission. Firmware, media, detections and enablement remain physically unconfirmed. Aliases are excluded. Battery-shaped readings are not separately validated. Direct event declarations are limited to motion and person. |
| Floodlight Cam E340 | T8425, type 47 | `unverified` | `unverified` | `partial` | `unverified` | Standalone firmware 1.6.4.6 has contributor-reported night vision, manual floodlight on/off and siren start/stop tests, shipped in v0.1.195. Siren timed expiry and readable state remain unconfirmed. Manual light has no independent state or automatic-expiry guarantee. Brightness, motion settings, pan/tilt, model aliases and attached routes are outside these control results. T9000 discovery, person and vehicle events, and retained snapshots confirmed. T9000 live video unresolved. |
| Floodlight Cam S330 / 2 Pro | T8423, type 38 | `unverified` | `partial` | `unverified` | `partial` | Discovery and event snapshot confirmed. Direct H.265 live video is stable in most attempts. CPU recovery after closing live view is reporter-confirmed on v0.1.117. Consistent first-open success is still awaiting confirmation. |
| Wired Wall Light Cam S100 | T84A1, type 151 | `unverified` | `unverified` | `unverified` | `partial` | Direct PPCS is confirmed. H.264 live video works on one setup, while another receives only delta slices. |
| Indoor Cam Pan & Tilt | T8410, type 31 | `unverified` | `confirmed` | `unverified` | `unverified` | Sensors, retained image, and live stream confirmed. |
| Indoor Cam Pan & Tilt | T8410C, numeric type not retained | `unverified` | `confirmed` | `unverified` | `unverified` | Sensors, retained image, and live stream confirmed. |
| Indoor Cam S350 | T8416, type 105 | `unverified` | `implemented` | `partial` | `implemented` | Discovery and entities confirmed on direct Wi-Fi and T9000. T9000 live video unresolved. Privacy mode is not exposed. Separately, T8416/type 104 behind T8N00 has contributor-tested pan, zoom, streaming quality and AI tracking on two cameras, firmware 1.5.6.4, 4 November 2026, shipped in v0.1.242, owner-only and off by default. See [NVR live controls](NVR_LIVE_CONTROLS.md). |
| Indoor Cam E30 4K | T8417, type 105 | `unverified` | `implemented` | `unverified` | `partial` | Admission and direct media are implemented. Live video is blank while codec startup remains unresolved. |
| Indoor Cam 2K | T8400, type 30 | `unverified` | `implemented` | `unverified` | `unverified` | Admission added in v0.1.63. Awaiting hardware confirmation. |
| Indoor Cam 2K Pan&Tilt | T8419, type 10009 | `unverified` | `implemented` | `unverified` | `unverified` | Admission added in v0.1.63. Awaiting hardware confirmation. |
| Indoor Cam C220 | T8W11C, type 10010 | `unverified` | `implemented` | `unverified` | `unverified` | Admitted as ready to test in v0.1.118. Inventory battery reads are reported. Live media is unavailable without a ready route. Hardware discovery, events and snapshots await confirmation. The separate exact T8W11C/type 10008 is admitted for testing in v0.1.196 after a direct Wi-Fi report on firmware 4.0.9.4. Its media, detections and controls remain hardware-unconfirmed; type 10008 aliases stay unadmitted. |
| eufyCam C37 | T814X, type 10037 | `unverified` | `implemented` | `unverified` | `unverified` | Admission added through a ready HomeBase 3 route. Hardware confirmation is outstanding. |
| eufyCam E40 | T8144, type 49 | `implemented` | `reported` | `mixed` | `reported` | HomeBase 2 discovery, fresh snapshots, and motion, person, pet, and sound events are confirmed. Chrome live view can run for more than 100 seconds after an occasional failed first attempt, while Safari freezes on its first frame. |

## T8151 idle-camera lookup and relay trial

Hardware evidence recorded on 10 November 2026: an awake-camera attempt
connected in 13,143 ms and later closed with 1,014 H.264 video frames, 1,087
audio frames, an acknowledged level-1 start and `client_stop`. Four later
presumed-idle attempts ended at approximately 20 seconds without a camera
identity or media-start command. The official app reportedly opens live view
reliably. Sleep is a plausible cause, but LTE NAT, stale peer endpoints and
missing relay negotiation are distinct hypotheses. No power-state measurement
or successful-app wake trace is available. The catalogue stays `ready_to_test`.

The original generic PPCS lookup counts replies, including duplicates, across
eight sockets. Its `alternate_lookup_candidates` counts `f182` replies, not
relay success. Those endpoints need relay registration rather than ordinary
CAM_CHECK. LAN replies in the generic path are not checked against the target
DID, so the seven local replies in the successful trace do not prove the LTE
camera answered on the LAN. `route=direct` describes standalone ownership.
`media_start_low_power` and owned startup recovery apply after connection on
other exact profiles; they cannot repair this lookup failure.

### Bounded on-demand trial

Exact T8150–T8153/type 110, standalone channel 0, can try a relay during an
explicit HA live-view or fresh-snapshot request. Provider and transport both
check that scope. Other devices retain the existing path. Recording-only and
implicit starts do not gain relay permission. No configuration flag or Home
Assistant integration change is needed on this test branch.

The trial pins resolved inventory rendezvous hosts and accepts cloud replies
only from those endpoints. Three seconds after an accepted request it can
negotiate a relay list, hello, allocated port and relay request. Each step
resends once per lookup tick, up to 16 sends, which fits inside the lookup
deadline, with four relay destinations. Each validated RLY_TO gets four client
registration packets on its originating socket, with that advertisement's
handle. There are at most four endpoint/socket registrations, each refreshed at
most once a second and 20 times in total. Exhausting the list/hello/port/request
path does not stop RLY_TO handling. Relay readiness must name the expected DID and
match a negotiated endpoint and socket. Direct replies must come from an
endpoint probed on that socket. The socket pool selects one winner and closes
losers; close and timeout retire relay work and pending DNS.

The existing 20-second lookup deadline remains the connection bound; there is
no reconnect loop or background keep-alive. The early fallback threshold is a
family-only trial policy, not an assertion about the vendor's threshold.
Automatic first-image warmup is disabled for this family. Retained-image reads
remain passive. Exact standalone LTE fresh captures get a 45-second default
budget for lookup, the existing first-frame wait and JPEG extraction, inside
the current integration's 60-second request. Explicit caller timeouts still
win and other devices retain their 30-second default.

The [bropat session](https://github.com/bropat/eufy-security-client/blob/master/src/p2p/session.ts)
and [SDK relay design](https://github.com/mega-yfue/eufy-sdk/pull/474) / [session](https://github.com/mega-yfue/eufy-sdk/blob/main/src/transport/p2p/p2p-session.ts)
were reviewed for protocol behaviour. No reference source was copied. No
verified T8151 HTTPS-wake endpoint or guest permission contract was found in
those reviewed paths. The gateway's `common.start_stream.config` is a portal
preflight read, not a wake command. Actual T8151 inventory values and extra
server-list fields were unavailable; the relay trial uses PPCS-advertised
endpoints rather than assuming such inventory fields exist.

### Upstream changes since v0.1.255

The branch was rebased onto v0.1.286. All T8151 hardware results above come
from the v0.1.255 build; none have been repeated on the new base.

- v0.1.279 (#876, #919) prefers each record's `app_conn` server list and
  keeps `p2p_conn` only as a fallback. The relay trial resolves its pinned
  rendezvous hosts from this normalized value, so on the new base the T8151
  lookup may query a different server list than the failed v0.1.255 attempts.
  Whether this changes idle-camera lookup is untested.
- Upstream issue #914 reports the same boundary on another LTE family:
  a shared-account T86P2/type 111 S330 fails with `stage=lookup`, `cam_id=0`
  and many direct lookup candidates on 0.1.278 and again on 0.1.282, after
  the server-list change. The maintainer concluded that change is not a
  complete fix and is comparing the LTE connection path. This weakens, but
  does not exclude, camera sleep as the only explanation for the T8151
  failure. Shared-account and LTE-path causes remain open. T86P2 is outside
  this branch's relay scope.

### Hardware result on the v0.1.286 rebase (2 December 2026)

Build 91acce8 on the same T8151, eufy app closed and more than five
minutes idle. Integration and motion-woken live view worked; idle live view did
not. The stage log showed two `relay_advertised` lines at about 4 s, `hello` at
4 s and `exhausted` at 8 s. It then closed at the unchanged 20 s lookup
deadline with `cam_id=0`, 864 direct and 24 alternate (RLY_TO) lookup
candidates, and no media start. The pasted excerpt did not include
`lookup_accepted`. The relay list reply was accepted (`hello` is only reached
that way), but no hello acknowledgement was accepted, and no RLY_RDY arrived for
the two registrations.

From the code: `exhausted` was the old three-sends-per-step cap, not the
lookup deadline. It also stopped RLY_TO handling. Apart from the two
registrations, the 24 relay advertisements were either deduplicated or, after
8 s, ignored, and the two registrations were never refreshed with later
handles. The two `relay_advertised` lines are two distinct
endpoint/socket registrations; the lookup uses up to eight sockets, and
duplicates of one endpoint/socket are deduplicated. They were not
double-processed. Compared with the reviewed relay design, which repeats relay
steps every tick until its connect deadline and answers every RLY_TO, the
trial now behaves as described above. The hello acknowledgement no longer has
to be exactly four bytes, because no reviewed reference defines a body for it.
These are corrections to the trial, not a demonstrated fix.

Both the direct path (864 punch candidates) and the relay path (RLY_RDY only
after both peers register) need the camera to act on something the rendezvous
server forwards. A camera that never answers either path is consistent with an
LTE modem or carrier NAT that cannot be reached while idle. No relay variant can
fix that without a wake step. No reviewed reference contains a wake command for
standalone LTE cameras, and none is guessed here.

### Hardware acceptance

Rebuild the fork app; it reports the upstream base version 0.1.286. Close other viewers and the
eufy app, wait at least five minutes without motion, then open HA live view.
Measure time to a moving picture, close it, wait again and repeat three times.
Compare the official app separately using the same guest account, without
opening it immediately before the HA attempt. Test **Capture snapshot** after
another idle interval and check that the image and timestamp are new.

`component=ppcs event=camera_lte_stage` reports fixed stage names, `path`,
`stage_ms` and `total_ms`. It excludes endpoints, serials, DIDs and keys.
Expected relay progression is `lookup_accepted`, negotiation or
`relay_advertised`, `relay_ready`, `lookup_complete path=relay`,
`media_start_sent`, `media_start_acked` and `first_video_output`. A direct path
can win instead. The last two observations can arrive in either order and
normalized output is not proof of HA decoding. Close should produce `closed`
and the existing provider `client_stop` outcome after the configured idle grace.
No startup or still-image refresh should emit LTE stages.

Each explicit LTE attempt also logs one
`component=ppcs event=camera_lte_relay_summary` line with `outcome`
(`lookup_complete` or `closed`), `path`, `client_stage` and fixed counters. For
each relay step it counts sends, accepted replies and rejections by reason
(`source`, `lane`, `stage`, `malformed`, `did`, `limit`). It also counts
`rly_to_new`, `rly_to_refresh`, `rly_pkt_sent`, `rly_rdy`,
`relay_source_replies` (any packet from a listed or advertised relay) and
`unknown_source_replies`. It has no endpoints, DIDs, serials, handles or keys.
Read it as follows:

- `list_reply=0`: the rendezvous server did not provide relays.
- `hello_sent>0 hello_ack=0 hello_rejected_*=0 relay_source_replies=0`: no
  listed relay answered at all.
- `hello_rejected_source>0` or `hello_rejected_lane>0`: a reply arrived but
  failed validation. Report that as a protocol finding.
- `rly_pkt_sent>0 rly_rdy=0 rly_rdy_rejected_*=0`: the relay never paired us
  with the camera, which suggests the camera never joined.
- `cam_id=0` with large `direct_lookup_candidates`: punching produced no camera
  reply.

`lookup_rejected` or absent acceptance does not establish camera sleep.
`exhausted` identifies a bounded relay attempt without establishing wake.
Sleeping-camera reachability, guest permissions, wire reply shapes and latency
remain unverified. If relay cannot reach the sleeping camera, identifying an
actual official-app cloud-wake transaction is the next step; no such command
is guessed by this implementation. Battery and LTE use need hardware checks.

### Evidence that would identify the official app's wake step

Only a comparison with the official app opening the same idle camera can show
the missing step. Useful evidence would be:

1. Timing and destinations of the official Android app's traffic from the tap
   on live view until video starts, on an idle camera, captured on the phone
   with a VPN-based capture app such as PCAPdroid (no root) exported as pcap.
   HTTPS content stays encrypted, but host names (TLS SNI), the order of HTTPS
   calls and the plain PPCS UDP packets are visible. A cloud call immediately
   before PPCS lookup, or a PPCS opcode the gateway never sends, would be the
   lead.
2. The same capture on a motion-woken camera, to separate the wake from normal
   connection setup.
3. The gateway's `camera_lte_relay_summary` for an idle attempt made shortly
   before or after, to compare counts.

The raw capture contains the camera DID, the DSK key in plain text, account
tokens in metadata, and home and carrier IP addresses. Keep it private. Share
only derived facts such as opcode sequences, host names, timing and payload
lengths.

## Doorbells and video locks

| Marketing model | Eufy model and type | Topology | Current capability notes | Evidence |
| --- | --- | --- | --- | --- |
| Video Doorbell | T8200, type 5 | Direct or self-parented | Discovery, entities, motion and person events, and retained event images are confirmed. Press notifications, live video, and on-demand snapshots remain unresolved. | Community, versions not consistently recorded. |
| Video Doorbell S4 | T8215, type 97 | HomeBase Professional S1 | Discovery, battery readings, motion, person and button-press events are reporter-confirmed on v0.1.209. Live video, snapshots and controls remain unconfirmed. | Community, gateway v0.1.209. |
| Video Doorbell S220 | T8210, type 7 | Direct, HomeBase 2, and HomeBase 3 | Live video and snapshots confirmed directly. Doorbell presses and motion detection control confirmed through HomeBase 3. One HomeBase 2 setup now has smooth playback, while another receives video data without rendering a view. | Developer and community, versions not consistently recorded. |
| Video Doorbell | T8213, type 91 | HomeBase 3 | Discovery, sensors, retained images, and live stream confirmed. | Developer, v0.1.63. |
| Video Doorbell E340 | T8214, type 94 | HomeBase 3 and T9000 | T9000 discovery and entities confirmed. T8030 live video has intermittent frame jumps. Motion, person, familiar-person updates, and corrected press routing are confirmed. Missing push deliveries remain under investigation. | Community reports, versions not consistently recorded. |
| Video Doorbell C30 | T8224, type 96 | Direct | Admission and doorbell press handling are implemented. With the default-off standalone doorbell option, normal live-view startup and reopening are reporter-confirmed on v0.1.191. A current JPEG from Capture snapshot is also reporter-confirmed on that version. Physical camera sleep remains unconfirmed. | Community evidence from `lsnewman`, issue #83, app/integration v0.1.59 reported; press support released in v0.1.63. |
| Familock S3 Max | T85V0, type 203 | HomeBase 3 | Discovery and main battery confirmed. H.265 media arrives, but visible playback, snapshots, doorbell events, and lock controls remain unverified or unsupported. | Community reports, versions not consistently recorded. |

## Other recognised devices

| Device | Eufy model and type | Current status |
| --- | --- | --- |
| MiniBase Chime | T8023, type 25 | Used as E340 doorbell connection metadata. No Home Assistant chime entity or settings. |
| Lock | T85D0, type 202 | Recognised as a non-camera device. Lock and access-control entities are not implemented. |

## Evidence maintenance

New evidence should record the device, topology, capability, result, date, app
version, integration version, Home Assistant Core version when available, and
the GitHub issue or user who supplied it. A release or code test can show that
the gateway path exists. Only a real device result should move a topology from
`implemented` to `confirmed`.
