import fs from "fs";
import path from "path";

const UID_MAP_PATH = path.resolve("scripts/uid_map.json");

export type UidMap = Record<string, string>;

let _cache: UidMap | null = null;

export function loadUidMap(): UidMap {
  if (_cache) return _cache;
  if (fs.existsSync(UID_MAP_PATH)) {
    _cache = JSON.parse(fs.readFileSync(UID_MAP_PATH, "utf8"));
    return _cache!;
  }
  _cache = {};
  return _cache;
}

export function saveUidMap(map: UidMap): void {
  _cache = map;
  fs.writeFileSync(UID_MAP_PATH, JSON.stringify(map, null, 2));
}

export function resolveUid(map: UidMap, firebaseUid?: string | null): string | null {
  if (!firebaseUid) return null;
  return map[firebaseUid] ?? null;
}

export function requireUid(map: UidMap, firebaseUid: string, context: string): string {
  const uid = map[firebaseUid];
  if (!uid) throw new Error(`UID not found for firebase_uid=${firebaseUid} in ${context}`);
  return uid;
}
