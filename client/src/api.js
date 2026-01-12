import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  timeout: 120000, // 2 Minutes (Wait longer for slow uploads)
});

export default api;
