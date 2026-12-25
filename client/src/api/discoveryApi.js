import api from './axios.js';

export async function searchBuyers(payload) {
  const { data } = await api.post('/discovery/search', payload, {
    timeout: 60000,
  });
  return {
    provider: data.provider || 'openstreetmap',
    query: data.query || '',
    count: data.count || 0,
    withEmailCount: data.withEmailCount || 0,
    results: data.data || [],
  };
}

export async function saveDiscoveredLeads(leads) {
  const { data } = await api.post('/discovery/save', { leads });
  return {
    message: data.message,
    ...data.data,
  };
}
