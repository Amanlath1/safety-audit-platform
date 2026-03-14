import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 30000, // 30 seconds — long enough for compressed uploads, short enough to trigger offline fallback quickly
});

export default api;
