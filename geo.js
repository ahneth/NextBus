// --- Geolocation, Haversine Distance & Proximity Stop Clustering ---
function haversineMeters(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const toRad = d => (d * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Two-stage GPS: high accuracy first, automatic Wi-Fi/cell fallback if indoor/timeout
function getUserPosition() {
    return new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
            reject(new Error('GEOLOCATION_UNSUPPORTED'));
            return;
        }

        navigator.geolocation.getCurrentPosition(
            pos => resolve({
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
                accuracy: Math.round(pos.coords.accuracy || 0)
            }),
            () => {
                // Fallback to lower-accuracy network/Wi-Fi positioning
                navigator.geolocation.getCurrentPosition(
                    pos => resolve({
                        lat: pos.coords.latitude,
                        lng: pos.coords.longitude,
                        accuracy: Math.round(pos.coords.accuracy || 0)
                    }),
                    err => reject(err),
                    { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
                );
            },
            { enableHighAccuracy: true, timeout: 6000, maximumAge: 15000 }
        );
    });
}

function normalizeStopBaseName(name) {
    return (name || '')
        .replace(/\s*\([A-Z]{2}\d+\)\s*/gi, '')
        .replace(/[,，].*$/, '')
        .trim()
        .toLowerCase();
}

// Group stops in close proximity (<= 35m, or same base name within 55m) into unified stop clusters
function clusterNearbyStops(stopsWithDist) {
    const sorted = [...stopsWithDist].sort((a, b) => a.distM - b.distM);
    const groups = [];

    sorted.forEach(stop => {
        const baseName = normalizeStopBaseName(stop.name_tc || stop.name_en);
        let matched = null;

        for (const g of groups) {
            const d = haversineMeters(stop.lat, stop.long, g.lat, g.lng);
            const sameName = baseName && baseName === g.baseName;
            if (d <= 35 || (sameName && d <= 55)) {
                matched = g;
                break;
            }
        }

        if (matched) {
            matched.stops.push(stop);
            if (stop.distM < matched.distM) {
                matched.distM = stop.distM;
            }
            if (!matched.operators.includes(stop.operator)) {
                matched.operators.push(stop.operator);
            }
        } else {
            groups.push({
                id: `grp-${stop.id}`,
                baseName: baseName,
                name_en: stop.name_en,
                name_tc: stop.name_tc,
                lat: stop.lat,
                lng: stop.long,
                distM: stop.distM,
                operators: [stop.operator],
                stops: [stop],
                routes: []
            });
        }
    });

    return groups;
}
