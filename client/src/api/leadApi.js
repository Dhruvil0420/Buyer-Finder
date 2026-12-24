import api from './axios.js';

export async function getLeads(params = {}) {
  const { data } = await api.get('/leads', { params });
  return {
    leads: data.data || [],
    pagination: data.pagination || {
      total: 0,
      page: 1,
      limit: 10,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: false,
    },
    facets: data.facets || { sources: [], types: [], countries: [] },
  };
}

export async function getLead(id) {
  const { data } = await api.get(`/leads/${id}`);
  return data.data;
}

export async function createLead(payload) {
  const { data } = await api.post('/leads', payload);
  return data.data;
}

export async function updateLead(id, payload) {
  const { data } = await api.patch(`/leads/${id}`, payload);
  return data.data;
}

export async function deleteLead(id) {
  const { data } = await api.delete(`/leads/${id}`);
  return data;
}

export async function bulkDeleteLeads(ids) {
  const { data } = await api.post('/leads/bulk-delete', { ids });
  return data.data;
}

export async function uploadLeadsCsv(file) {
  const formData = new FormData();
  formData.append('file', file);

  const { data } = await api.post('/leads/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  });

  return {
    message: data.message,
    ...data.data,
  };
}

export async function classifyLeads(payload = {}) {
  const { data } = await api.post('/leads/classify', payload, {
    timeout: 60000,
  });

  return {
    message: data.message,
    ...data.data,
  };
}
