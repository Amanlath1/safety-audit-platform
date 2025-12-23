import axios from 'axios';

const api = axios.create({
  baseURL: 'http://3.111.170.29:5000/api', 
});

export default api;
