import ApiError from '../utils/ApiError.js';

const PLACES_SEARCH_URL = 'https://places.googleapis.com/v1/places:searchText';
const NOMINATIM_SEARCH_URL = 'https://nominatim.openstreetmap.org/search';
const OVERPASS_API_URL = 'https://overpass-api.de/api/interpreter';

const FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.addressComponents',
  'places.nationalPhoneNumber',
  'places.internationalPhoneNumber',
  'places.websiteUri',
  'places.primaryType',
  'places.primaryTypeDisplayName',
  'places.types',
  'places.googleMapsUri',
].join(',');

function getUserAgent() {
  return process.env.DISCOVERY_USER_AGENT || 'BuyerFinderBot/1.0 (+public-contact-discovery)';
}

export function hasRealGoogleKey(rawKey = process.env.GOOGLE_PLACES_API_KEY) {
  const key = String(rawKey || '').trim();
  if (!key) return false;
  if (/your_.*_here|placeholder|changeme/i.test(key)) return false;
  return key.startsWith('AIza');
}

export function resolveDiscoveryProvider() {
  const forced = String(process.env.DISCOVERY_PROVIDER || 'auto').trim().toLowerCase();
  if (forced === 'google' || forced === 'google_places') return 'google_places';
  if (forced === 'osm' || forced === 'openstreetmap') return 'openstreetmap';
  return hasRealGoogleKey() ? 'google_places' : 'openstreetmap';
}

function findComponent(components = [], types = []) {
  const match = components.find((comp) =>
    Array.isArray(comp.types) && comp.types.some((t) => types.includes(t))
  );
  return match?.longText || match?.shortText || '';
}

function inferLeadType(place) {
  const types = Array.isArray(place.types) ? place.types : [];
  if (types.includes('wholesaler')) return 'wholesaler';
  if (types.includes('distributor')) return 'distributor';
  if (types.includes('store') || types.includes('home_goods_store') || types.includes('gift_shop')) {
    return 'retailer';
  }
  return 'buyer';
}

function inferOsmLeadType(tags = {}, fallback = 'buyer') {
  const shop = String(tags.shop || '').toLowerCase();
  const wholesale = String(tags.wholesale || '').toLowerCase();
  if (wholesale || shop === 'wholesale') return 'wholesaler';
  if (shop) return 'retailer';
  return fallback;
}

export function buildPlacesQuery({ keyword, city, state, country }) {
  return [keyword, city, state, country]
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean)
    .join(' ');
}

function formatOsmAddress(address = {}, fallbackDisplay = '') {
  const parts = [
    [address.house_number, address.road].filter(Boolean).join(' '),
    address.city || address.town || address.village || address.municipality || '',
    address.state || '',
    address.postcode || '',
    address.country || '',
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : fallbackDisplay;
}

function escapeOverpassRegex(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\"]/g, '');
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const text = await response.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { ok: response.ok, status: response.status, json, text };
  } finally {
    clearTimeout(timer);
  }
}

export function mapNominatimItem(item, fallback = {}) {
  const tags = item.extratags || {};
  const addr = item.address || {};
  const name = (item.name || tags.name || item.display_name?.split(',')[0] || '').trim();
  if (!name) return null;

  const website = tags.website || tags['contact:website'] || tags.url || '';
  const phone = tags.phone || tags['contact:phone'] || tags['contact:mobile'] || '';
  const emailHint = tags.email || tags['contact:email'] || '';
  const city = addr.city || addr.town || addr.village || addr.municipality || fallback.city || '';
  const state = addr.state || fallback.state || '';
  const country = addr.country || fallback.country || '';

  return {
    placeId: `osm:${item.osm_type || 'n'}:${item.osm_id || item.place_id || name}`,
    name,
    company: name,
    phone,
    website,
    emailHint,
    address: formatOsmAddress(addr, item.display_name || ''),
    city,
    state,
    country,
    source: 'openstreetmap',
    type: inferOsmLeadType(tags, 'business'),
    category: [item.class, item.type].filter(Boolean).join(': ').replace(/_/g, ' '),
    googleMapsUrl:
      item.lat && item.lon
        ? `https://www.openstreetmap.org/?mlat=${item.lat}&mlon=${item.lon}#map=16/${item.lat}/${item.lon}`
        : '',
  };
}

export function mapOverpassElement(el, fallback = {}) {
  const tags = el.tags || {};
  const name = (tags.name || '').trim();
  if (!name) return null;

  const website = tags.website || tags['contact:website'] || tags.url || '';
  const phone = tags.phone || tags['contact:phone'] || tags['contact:mobile'] || '';
  const emailHint = tags.email || tags['contact:email'] || '';
  const city = tags['addr:city'] || fallback.city || '';
  const state = tags['addr:state'] || fallback.state || '';
  const country = tags['addr:country'] || fallback.country || '';
  const street = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ');
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;

  return {
    placeId: `osm:${el.type || 'node'}:${el.id}`,
    name,
    company: name,
    phone,
    website,
    emailHint,
    address: [street, city, state, country].filter(Boolean).join(', '),
    city,
    state,
    country,
    source: 'openstreetmap',
    type: inferOsmLeadType(tags, 'business'),
    category: (tags.shop || tags.leisure || tags.amenity || tags.office || '').replace(/_/g, ' '),
    googleMapsUrl:
      lat && lon
        ? `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`
        : '',
  };
}

function buildOverpassQuery({ south, west, north, east, keyword, limit }) {
  const terms = String(keyword || '')
    .toLowerCase()
    .split(/\s+/)
    .map(escapeOverpassRegex)
    .filter((t) => t.length >= 3);

  const nameRegex = terms.length > 0 ? terms.join('|') : '';
  const isBowlQuery = /bowl|sound|healing|zen|yoga|meditat|wellness|holistic|crystal|gift/i.test(
    keyword || ''
  );

  const bbox = `${south},${west},${north},${east}`;
  const clauses = [];

  if (nameRegex) {
    clauses.push(`node["name"~"${nameRegex}",i](${bbox});`);
    clauses.push(`way["name"~"${nameRegex}",i](${bbox});`);
  }

  if (isBowlQuery) {
    clauses.push(`node["shop"~"gift|music|musical_instrument|wellness|new_age|spiritual|craft|religion|health_food|home_goods",i](${bbox});`);
    clauses.push(`way["shop"~"gift|music|musical_instrument|wellness|new_age|spiritual|craft|religion|health_food|home_goods",i](${bbox});`);
    clauses.push(`node["leisure"="yoga"](${bbox});`);
    clauses.push(`node["healthcare"="alternative"](${bbox});`);
  }

  if (clauses.length === 0) {
    clauses.push(`node["shop"](${bbox});`);
  }

  return `[out:json][timeout:12];(${clauses.join('')});out center ${Math.max(limit * 3, 25)};`;
}

export async function searchOpenStreetMap({
  keyword,
  city = '',
  state = '',
  country = '',
  maxResults = 12,
  timeoutMs = 12000,
  fetchImpl = fetch,
}) {
  const clampedMax = Math.min(20, Math.max(1, Number.parseInt(maxResults, 10) || 12));
  const locationQuery = [city, state, country].map((s) => s.trim()).filter(Boolean).join(', ');
  const fullQuery = buildPlacesQuery({ keyword, city, state, country });
  const headers = {
    'User-Agent': getUserAgent(),
    Accept: 'application/json',
  };

  const results = [];
  const seen = new Set();
  const pushUnique = (entry) => {
    if (!entry) return;
    const key = `${entry.name.toLowerCase()}|${(entry.website || entry.city || '').toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    results.push(entry);
  };

  const fallback = { city: city.trim(), state: state.trim(), country: country.trim() };

  // 1. Direct Nominatim search (returns matching named businesses + websites/phones when mapped)
  try {
    const nomUrl = new URL(NOMINATIM_SEARCH_URL);
    nomUrl.searchParams.set('q', fullQuery);
    nomUrl.searchParams.set('format', 'jsonv2');
    nomUrl.searchParams.set('addressdetails', '1');
    nomUrl.searchParams.set('extratags', '1');
    nomUrl.searchParams.set('limit', String(clampedMax));

    const nomRes = await fetchJsonWithTimeout(
      nomUrl.href,
      { headers },
      timeoutMs
    );
    if (nomRes.ok && Array.isArray(nomRes.json)) {
      for (const item of nomRes.json) {
        if (results.length >= clampedMax) break;
        pushUnique(mapNominatimItem(item, fallback));
      }
    }
  } catch {
    // Continue to Overpass fallback if location is provided
  }

  // 2. If more results are needed and a location is provided, query Overpass API inside location bbox
  if (results.length < clampedMax && locationQuery) {
    try {
      const geoUrl = new URL(NOMINATIM_SEARCH_URL);
      geoUrl.searchParams.set('q', locationQuery);
      geoUrl.searchParams.set('format', 'jsonv2');
      geoUrl.searchParams.set('limit', '1');

      const geoRes = await fetchJsonWithTimeout(geoUrl.href, { headers }, 8000);
      const area = geoRes.ok && Array.isArray(geoRes.json) ? geoRes.json[0] : null;

      if (area?.boundingbox && area.boundingbox.length === 4) {
        const [south, north, west, east] = area.boundingbox.map(Number);
        // Limit oversized country bboxes so Overpass responds quickly
        const latSpan = Math.abs(north - south);
        const lonSpan = Math.abs(east - west);
        const safeSouth = latSpan > 2 ? (south + north) / 2 - 0.8 : south;
        const safeNorth = latSpan > 2 ? (south + north) / 2 + 0.8 : north;
        const safeWest = lonSpan > 2 ? (west + east) / 2 - 0.8 : west;
        const safeEast = lonSpan > 2 ? (west + east) / 2 + 0.8 : east;

        const overpassQuery = buildOverpassQuery({
          south: safeSouth,
          west: safeWest,
          north: safeNorth,
          east: safeEast,
          keyword,
          limit: clampedMax,
        });

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const ovRes = await fetchImpl(OVERPASS_API_URL, {
            method: 'POST',
            headers: {
              'User-Agent': getUserAgent(),
              'Content-Type': 'application/x-www-form-urlencoded',
              Accept: 'application/json',
            },
            body: `data=${encodeURIComponent(overpassQuery)}`,
            signal: controller.signal,
          });
          if (ovRes.ok) {
            const ovJson = await ovRes.json().catch(() => ({}));
            const elements = Array.isArray(ovJson.elements) ? ovJson.elements : [];
            // Prefer entries that have a website or phone
            const mapped = elements
              .map((el) => mapOverpassElement(el, fallback))
              .filter(Boolean)
              .sort((a, b) => {
                const scoreA = (a.website ? 2 : 0) + (a.phone ? 1 : 0) + (a.emailHint ? 1 : 0);
                const scoreB = (b.website ? 2 : 0) + (b.phone ? 1 : 0) + (b.emailHint ? 1 : 0);
                return scoreB - scoreA;
              });

            for (const entry of mapped) {
              if (results.length >= clampedMax) break;
              pushUnique(entry);
            }
          }
        } finally {
          clearTimeout(timer);
        }
      }
    } catch {
      // Return whatever results Nominatim found
    }
  }

  return results.slice(0, clampedMax);
}

async function searchGooglePlaces({
  keyword,
  city = '',
  state = '',
  country = '',
  maxResults = 12,
  timeoutMs = 12000,
}) {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!hasRealGoogleKey(apiKey)) {
    throw new ApiError(
      500,
      'GOOGLE_PLACES_API_KEY is missing or still a placeholder. Remove DISCOVERY_PROVIDER=google to use free OpenStreetMap discovery instead.'
    );
  }

  const textQuery = buildPlacesQuery({ keyword, city, state, country });
  const clampedMax = Math.min(20, Math.max(1, Number.parseInt(maxResults, 10) || 12));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetch(PLACES_SEARCH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': FIELD_MASK,
      },
      body: JSON.stringify({
        textQuery,
        maxResultCount: clampedMax,
      }),
      signal: controller.signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new ApiError(504, 'Google Places search timed out. Please try again.');
    }
    throw new ApiError(502, `Failed to reach Google Places API: ${error.message}`);
  } finally {
    clearTimeout(timer);
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload?.error?.message || `Google Places API error (${response.status})`;
    throw new ApiError(response.status >= 500 ? 502 : response.status, message);
  }

  const places = Array.isArray(payload.places) ? payload.places : [];

  return places.map((place) => {
    const components = place.addressComponents || [];
    const name = place.displayName?.text?.trim() || 'Unknown Business';
    const parsedCity =
      findComponent(components, ['locality', 'postal_town', 'sublocality']) || city.trim();
    const parsedState =
      findComponent(components, ['administrative_area_level_1']) || state.trim();
    const parsedCountry = findComponent(components, ['country']) || country.trim();

    return {
      placeId: place.id || '',
      name,
      company: name,
      phone: place.internationalPhoneNumber || place.nationalPhoneNumber || '',
      website: place.websiteUri || '',
      address: place.formattedAddress || '',
      city: parsedCity,
      state: parsedState,
      country: parsedCountry,
      source: 'google_places',
      type: inferLeadType(place),
      category: place.primaryTypeDisplayName?.text || place.primaryType || '',
      googleMapsUrl: place.googleMapsUri || '',
    };
  });
}

export async function searchPlaces(params = {}) {
  const textQuery = buildPlacesQuery(params);
  if (!textQuery) {
    throw new ApiError(400, 'Please enter a keyword or location to search');
  }

  const provider = resolveDiscoveryProvider();
  if (provider === 'google_places') {
    return searchGooglePlaces(params);
  }
  return searchOpenStreetMap(params);
}
