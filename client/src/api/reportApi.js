import api from './axios.js';

export async function getReportSummary() {
  const { data } = await api.get('/reports/summary');
  return data.data;
}
