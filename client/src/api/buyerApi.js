import api from './axios.js';

export async function checkHealth() {
  const { data } = await api.get('/health');
  return data;
}

export async function getBuyers(params = {}) {
  const { data } = await api.get('/buyers', { params });
  return data.data;
}

export async function getBuyerStats() {
  const { data } = await api.get('/buyers/stats');
  return data.data;
}

export async function createBuyer(payload) {
  const { data } = await api.post('/buyers', payload);
  return data.data;
}

export async function updateBuyer(id, payload) {
  const { data } = await api.patch(`/buyers/${id}`, payload);
  return data.data;
}

export async function deleteBuyer(id) {
  const { data } = await api.delete(`/buyers/${id}`);
  return data;
}
