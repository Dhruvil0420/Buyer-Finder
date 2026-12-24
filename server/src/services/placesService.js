import ApiError from '../utils/ApiError.js';

const PLACES_SEARCH_URL = 'https://places.googleapis.com/v1/places:searchText';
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

export function buildPlacesQuery({ keyword, city, state, country }) {
  return [keyword, city, state, country]
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean)
    .join(' ');
}

export async function searchPlaces({
  keyword,
  city = '',
  state = '',
  country = '',
  maxResults = 12,
  timeoutMs = 12000,
}) {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) {
    throw new ApiError(
      500,
      'GOOGLE_PLACES_API_KEY is not configured. Add it to server/.env before running discovery searches.'
    );
  }

  const textQuery = buildPlacesQuery({ keyword, city, state, country });
  if (!textQuery) {
    throw new ApiError(400, 'Please enter a keyword or location to search');
  }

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
