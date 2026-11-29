// Data Caches (Added kmbRouteList to cache the master list)
const cache = { kmb: { stops: {} }, ctb: { stops: {} } };
let kmbRouteListCache = null;

// App State
const appState = {
    route: '',
    availableDirs: [],
    selectedDirObj: null,
    availableStops: [],
    selectedStopId: '',
    etas: []
};

let countdownInterval = null;
