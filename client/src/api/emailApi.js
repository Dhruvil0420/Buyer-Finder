import api from './axios.js';

export async function getEmailQuota() {
  const { data } = await api.get('/emails/quota');
  return data.data;
}

export async function getEmailLogs(limit = 25) {
  const { data } = await api.get('/emails/logs', { params: { limit } });
  return {
    logs: data.data || [],
    quota: data.quota,
  };
}

export async function getEmailHistory(params = {}) {
  const { data } = await api.get('/emails/history', { params });
  return {
    logs: data.data || [],
    pagination: data.pagination || {
      total: 0,
      page: 1,
      limit: 15,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: false,
    },
    summary: data.summary || { total: 0, sent: 0, skipped: 0, failed: 0 },
  };
}

export async function sendEmails({ subject, message, recipientIds, attachment }) {
  const formData = new FormData();
  formData.append('subject', subject);
  formData.append('message', message);
  formData.append('recipientIds', JSON.stringify(recipientIds));
  if (attachment) {
    formData.append('attachment', attachment);
  }

  const { data } = await api.post('/emails/send', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 180000,
  });

  return {
    message: data.message,
    ...data.data,
  };
}
