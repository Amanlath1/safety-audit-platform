import axios from 'axios';

const api = axios.create({
  baseURL: 'http://3.109.54.182:5000/api', 
});

export default api;
