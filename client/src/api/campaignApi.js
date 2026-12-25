import api from './axios.js';

export async function getTemplates(params = {}) {
  const { data } = await api.get('/templates', { params });
  return data.data || [];
}

export async function createTemplate(payload) {
  const { data } = await api.post('/templates', payload);
  return data.data;
}

export async function updateTemplate(id, payload) {
  const { data } = await api.patch(`/templates/${id}`, payload);
  return data.data;
}

export async function deleteTemplate(id) {
  const { data } = await api.delete(`/templates/${id}`);
  return data;
}

export async function getCampaigns(params = {}) {
  const { data } = await api.get('/campaigns', { params });
  return {
    campaigns: data.data || [],
    counts: data.counts || { total: 0, draft: 0, scheduled: 0, active: 0, paused: 0, completed: 0 },
  };
}

export async function previewCampaignAudience(payload) {
  const { data } = await api.post('/campaigns/preview-audience', payload);
  return data.data;
}

export async function createCampaign(payload) {
  const { data } = await api.post('/campaigns', payload);
  return data.data;
}

export async function updateCampaign(id, payload) {
  const { data } = await api.patch(`/campaigns/${id}`, payload);
  return data.data;
}

export async function scheduleCampaign(id, scheduledAt) {
  const { data } = await api.post(`/campaigns/${id}/schedule`, { scheduledAt });
  return data.data;
}

export async function pauseCampaign(id) {
  const { data } = await api.post(`/campaigns/${id}/pause`);
  return data.data;
}

export async function resumeCampaign(id) {
  const { data } = await api.post(`/campaigns/${id}/resume`);
  return data.data;
}

export async function runCampaignNow(id, stepNumber = null) {
  const { data } = await api.post(
    `/campaigns/${id}/run`,
    stepNumber ? { stepNumber } : {},
    { timeout: 180000 }
  );
  return { message: data.message, ...data.data };
}

export async function deleteCampaign(id) {
  const { data } = await api.delete(`/campaigns/${id}`);
  return data;
}

export async function uploadCampaignAttachment(id, file) {
  const formData = new FormData();
  formData.append('attachment', file);
  const { data } = await api.post(`/campaigns/${id}/attachment`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  });
  return data.data;
}

export async function removeCampaignAttachment(id) {
  const { data } = await api.delete(`/campaigns/${id}/attachment`);
  return data.data;
}

export async function downloadCampaignAttachment(id, fallbackName = 'presentation.pdf') {
  const response = await api.get(`/campaigns/${id}/attachment`, { responseType: 'blob' });
  const blobUrl = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = fallbackName;
  link.click();
  URL.revokeObjectURL(blobUrl);
}
