// Data Caches (KMB master list + per-operator stop details + via-stops cache)
const cache = {
    kmb: { stops: {}, allStops: null, routeStops: {} },
    ctb: { stops: {}, allStops: null, routeStops: {} }
};
let kmbRouteListCache = null;

// App State
const appState = {
    activeTab: 'eta',
    lang: localStorage.getItem('hkBusLang') || 'zh',
    route: '',
    availableDirs: [],
    selectedDirObj: null,
    availableStops: [],
    selectedStopId: '',
    etas: [],
    searchOpen: false,
    editFavoritesMode: false,
    editingBookmarkId: null,
    expandedFavIds: new Set(),
    favoriteEtas: {},     // { [bookmarkId]: Array<etaObj> }
    favoriteErrors: {},   // { [bookmarkId]: boolean }
    find: {
        lat: null,
        lng: null,
        accuracy: null,
        radiusM: 50,
        mapVisible: false,
        filterQuery: '',
        isLocating: false,
        isLoadingVia: false,
        statusMsg: '',
        kmbLoadedCount: 0,
        ctbLoadedCount: 0,
        nearestStopDistM: null,
        groups: [],           // Clustered nearby stop groups with discovered routes
        collapsedGroups: new Set(),
        selectedPinStop: null,
        showInactive: false
    }
};

let countdownInterval = null;
let secondsLeft = 30;
let lastUpdatedTime = '--:--';
