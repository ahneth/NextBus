#!/usr/bin/env python3
"""
Fetch official Citybus (CTB) routes, route-stop sequences, and stop coordinates
from DATA.GOV.HK and write a compact static index `ctb_stops.json` for NextBus HK.
Uses Python standard library only (zero pip dependencies).
"""

import json
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone, timedelta
from pathlib import Path

HKT = timezone(timedelta(hours=8))
BASE_URL = "https://rt.data.gov.hk/v2/transport/citybus"
HEADERS = {"User-Agent": "NextBusHK-IndexBuilder/1.3 (+https://github.com)"}
MAX_WORKERS = 12


def fetch_json(url: str, retries: int = 3, timeout: int = 15):
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                if resp.status == 200:
                    return json.loads(resp.read().decode("utf-8"))
        except Exception:
            if attempt < retries - 1:
                time.sleep(0.5 * (attempt + 1))
    return None


def main():
    print("1/3 Fetching Citybus route master list...")
    route_resp = fetch_json(f"{BASE_URL}/route/CTB")
    if not route_resp or not isinstance(route_resp.get("data"), list):
        raise RuntimeError("Failed to fetch Citybus route list from DATA.GOV.HK")

    routes_meta = {}
    for r in route_resp["data"]:
        code = (r.get("route") or "").strip()
        if code:
            routes_meta[code] = {
                "orig_en": r.get("orig_en") or "",
                "orig_tc": r.get("orig_tc") or "",
                "dest_en": r.get("dest_en") or "",
                "dest_tc": r.get("dest_tc") or "",
            }
    print(f"    Found {len(routes_meta)} Citybus routes.")

    print("2/3 Fetching outbound & inbound route-stop sequences...")
    tasks = []
    for code in sorted(routes_meta.keys()):
        tasks.append((code, "outbound"))
        tasks.append((code, "inbound"))

    stop_to_routes = {}  # stop_id -> list of route refs
    route_stops_index = {}  # "route|bound" -> [stop_id, ...]
    unique_stop_ids = set()

    def fetch_rs(task):
        code, bound = task
        data = fetch_json(f"{BASE_URL}/route-stop/CTB/{code}/{bound}")
        return code, bound, (data.get("data") if isinstance(data, dict) else None)

    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as pool:
        futures = [pool.submit(fetch_rs, t) for t in tasks]
        for fut in as_completed(futures):
            code, bound, items = fut.result()
            if not items:
                continue
            meta = routes_meta[code]
            dest_en = meta["dest_en"] if bound == "outbound" else meta["orig_en"]
            dest_tc = meta["dest_tc"] if bound == "outbound" else meta["orig_tc"]

            seq_ids = []
            for item in items:
                sid = (item.get("stop") or "").strip()
                if not sid:
                    continue
                seq = int(item.get("seq") or 0)
                unique_stop_ids.add(sid)
                seq_ids.append(sid)
                stop_to_routes.setdefault(sid, []).append({
                    "route": code,
                    "bound": bound,
                    "seq": seq,
                    "dest_en": dest_en,
                    "dest_tc": dest_tc,
                })
            if seq_ids:
                route_stops_index[f"{code}|{bound}"] = seq_ids

    print(f"    Discovered {len(unique_stop_ids)} unique Citybus stops across {len(route_stops_index)} directions.")

    print("3/3 Fetching coordinates and names for all unique Citybus stops...")
    stops_out = []

    def fetch_stop(sid):
        data = fetch_json(f"{BASE_URL}/stop/{sid}")
        return sid, (data.get("data") if isinstance(data, dict) else None)

    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as pool:
        futures = [pool.submit(fetch_stop, sid) for sid in sorted(unique_stop_ids)]
        for fut in as_completed(futures):
            sid, info = fut.result()
            if not info or not info.get("lat") or not info.get("long"):
                continue
            try:
                lat = round(float(info["lat"]), 6)
                lng = round(float(info["long"]), 6)
            except (ValueError, TypeError):
                continue

            # Deduplicate routes at this stop by (route, bound)
            seen = set()
            clean_routes = []
            for r in sorted(stop_to_routes.get(sid, []), key=lambda x: (x["route"], x["bound"], x["seq"])):
                k = (r["route"], r["bound"])
                if k not in seen:
                    seen.add(k)
                    clean_routes.append(r)

            stops_out.append({
                "id": sid,
                "name_en": info.get("name_en") or sid,
                "name_tc": info.get("name_tc") or info.get("name_en") or sid,
                "lat": lat,
                "long": lng,
                "routes": clean_routes,
            })

    stops_out.sort(key=lambda s: s["id"])

    payload = {
        "updatedAt": datetime.now(HKT).strftime("%Y-%m-%d %H:%M HKT"),
        "stopCount": len(stops_out),
        "stops": stops_out,
        "routeStops": route_stops_index,
    }

    out_path = Path(__file__).resolve().parent / "ctb_stops.json"
    out_path.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(f"Wrote {out_path} ({len(stops_out)} stops, {out_path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
