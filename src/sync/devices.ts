import { useSyncExternalStore } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";
import * as encoding from "lib0/encoding";
import * as decoding from "lib0/decoding";
import { fromBase64, toBase64 } from "lib0/buffer";
import type { VaultEngine } from "./engine.ts";
import { setSyncStatus, syncState } from "./syncStatus.ts";

export type Device = { id: string; name: string };
type RemoteVault = { id: string; name: string };
export type Pairing =
  | { step: "starting" }
  | { step: "showing"; code: string }
  | { step: "searching" }
  | { step: "confirm"; name: string; check: string }
  | { step: "waiting"; name: string }
  | { step: "done"; name: string }
  | { step: "failed"; message: string };
type DeviceState = {
  id: string;
  name: string;
  devices: Device[];
  linked: string[];
  vaults: Record<string, RemoteVault[]>;
  pairing: Pairing | null;
};
type Event =
  | { kind: "linked"; device: string; first: boolean }
  | { kind: "unlinked"; device: string }
  | { kind: "message"; device: string; data: string }
  | { kind: "devices" }
  | { kind: "confirm"; name: string; check: string }
  | { kind: "paired"; name: string }
  | { kind: "pairingFailed"; message: string };
type Vaults = {
  vaults(): RemoteVault[];
  engine(vault: string): Promise<VaultEngine>;
  engines(): VaultEngine[];
  run(task: () => Promise<void>): void;
  error(message: string): void;
};

let state: DeviceState = { id: "", name: "", devices: [], linked: [], vaults: {}, pairing: null };
const listeners = new Set<() => void>();
function patch(update: Partial<DeviceState>) {
  state = { ...state, ...update };
  publishStatus();
  listeners.forEach((notify) => notify());
}
export function publishStatus() {
  const own = app?.vaults().map((v) => v.id) ?? [];
  const engines = app?.engines() ?? [];
  const devices = state.devices.map(({ id, name }) => ({
    name,
    state: syncState(
      state.linked.includes(id),
      own,
      state.vaults[id]?.map((v) => v.id),
      (vault) => engines.some((e) => e.vault === vault && e.isSynced(id)),
    ),
  }));
  const online = devices.some((d) => d.state !== "offline");
  setSyncStatus({ devices, error: null, ...(online ? {} : { transfer: null }) });
}
export function useDevices() {
  return useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => state,
  );
}

export const COLORS = ["#2563eb", "#db2777", "#16a34a", "#d97706", "#9333ea", "#0891b2", "#dc2626"];
export function defaultColor(device: string) {
  let hash = 0;
  for (const char of device) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return COLORS[hash % COLORS.length];
}
export const deviceColor = (device: string) => `var(--device-${device}, ${defaultColor(device)})`;

export function cursorUser() {
  const color = deviceColor(state.id);
  return {
    name: state.name || "Another device",
    color,
    colorLight: `color-mix(in srgb, ${color} 20%, transparent)`,
  };
}
export const ownDevice = () => ({ id: state.id, name: state.name });

let app: Vaults | undefined;
/** Links on which this side starts comparing notes. */
const first = new Set<string>();
const outgoing = new Map<string, Promise<void>>();

/** Messages to one device are sent in order. Failures are fine: devices compare notes on reconnecting. */
export function sendTo(device: string, message: Uint8Array) {
  const before = outgoing.get(device) ?? Promise.resolve();
  const sent = before
    .then(() =>
      state.linked.includes(device)
        ? invoke<void>("sync_send", { device, data: toBase64(message) })
        : undefined,
    )
    .catch((error) => app?.error(String(error)));
  outgoing.set(device, sent);
  return sent;
}

// A message starts with its vault's ID. An empty ID means it's a vault list.
function sendVaults(device: string) {
  const e = encoding.createEncoder();
  encoding.writeVarString(e, "");
  encoding.writeVarString(e, JSON.stringify(app?.vaults() ?? []));
  sendTo(device, encoding.toUint8Array(e));
}
export function announceVaults() {
  for (const device of state.linked) {
    sendVaults(device);
    compare(device);
  }
  if (state.linked.length) publishStatus();
}
function compare(device: string) {
  if (!app || !first.has(device)) return;
  const { run, error } = app;
  const own = new Set(app.vaults().map((v) => v.id));
  for (const { id } of state.vaults[device] ?? []) {
    if (!own.has(id)) continue;
    app.engine(id).then(
      (engine) =>
        run(async () => {
          if (state.linked.includes(device) && !engine.isConnected(device)) await engine.connect(device);
        }),
      (reason) => error(String(reason)),
    );
  }
}
function receive(device: string, data: string) {
  const d = decoding.createDecoder(fromBase64(data));
  const vault = decoding.readVarString(d);
  if (!vault) {
    const list: unknown = JSON.parse(decoding.readVarString(d));
    const vaults = (Array.isArray(list) ? list : []).filter(
      (v): v is RemoteVault => typeof v?.id === "string" && typeof v?.name === "string",
    );
    patch({ vaults: { ...state.vaults, [device]: vaults } });
    compare(device);
    return;
  }
  if (!app?.vaults().some((v) => v.id === vault)) return;
  void app
    .engine(vault)
    .then((engine) => {
      if (state.linked.includes(device)) engine.receive(device, d);
    })
    .catch((error) => app?.error("Sync: " + String(error)));
}

function onEvent(event: Event) {
  switch (event.kind) {
    case "linked":
      if (event.first) first.add(event.device);
      patch({ linked: [...state.linked.filter((d) => d !== event.device), event.device] });
      sendVaults(event.device);
      break;
    case "unlinked": {
      const { [event.device]: _, ...vaults } = state.vaults;
      first.delete(event.device);
      for (const engine of app?.engines() ?? []) engine.disconnect(event.device);
      patch({ linked: state.linked.filter((d) => d !== event.device), vaults });
      break;
    }
    case "message":
      try {
        receive(event.device, event.data);
      } catch (error) {
        app?.error("Sync: " + String(error));
      }
      break;
    case "devices":
      void loadDevices();
      break;
    case "confirm":
      patch({ pairing: { step: "confirm", name: event.name, check: event.check } });
      break;
    case "paired":
      patch({ pairing: { step: "done", name: event.name } });
      break;
    case "pairingFailed":
      if (state.pairing) patch({ pairing: { step: "failed", message: event.message } });
      break;
  }
}
async function loadDevices() {
  const { id = "", name, devices } = await invoke<{ id?: string; name: string; devices: Device[] }>("sync_devices");
  patch({ id, name, devices });
  for (const engine of app?.engines() ?? []) {
    engine.user = cursorUser();
    engine.device = ownDevice();
  }
}

export function startDevices(vaults: Vaults) {
  app = vaults;
  const loaded = loadDevices();
  void (async () => {
    try {
      await loaded;
      const events = new Channel<Event>();
      events.onmessage = onEvent;
      await invoke("sync_start", { events });
    } catch (error) {
      setSyncStatus({ error: String(error) });
    }
  })();
  return loaded.catch(() => {});
}

const attempt = async (step: Pairing, task: () => Promise<void>) => {
  patch({ pairing: step });
  try {
    await task();
  } catch (error) {
    patch({ pairing: { step: "failed", message: String(error) } });
  }
};
export const deviceActions = {
  showCode: () =>
    attempt({ step: "starting" }, async () => {
      const code = await invoke<string>("pair_show");
      if (state.pairing?.step === "starting") patch({ pairing: { step: "showing", code } });
      else if (!state.pairing) await invoke("pair_cancel");
    }),
  enterCode: (code: string) => attempt({ step: "searching" }, () => invoke("pair_enter", { code })),
  confirm: (accept: boolean) => {
    if (state.pairing?.step !== "confirm") return;
    patch({ pairing: accept ? { step: "waiting", name: state.pairing.name } : null });
    void invoke("pair_confirm", { accept });
  },
  stopPairing: () => {
    const { pairing } = state;
    patch({ pairing: null });
    if (pairing && pairing.step !== "done" && pairing.step !== "failed") void invoke("pair_cancel");
  },
  rename: (device: string | null, name: string) => invoke<void>("device_rename", { device, name }),
  remove: (device: string) => invoke<void>("device_remove", { device }),
};
