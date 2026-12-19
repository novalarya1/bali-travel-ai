export { API_BASE_URL } from '../../services/api';

export const getAuthHeaders = (token) => ({
  'Content-Type': 'application/json',
  Accept: 'application/json',
  Authorization: `Bearer ${token}`,
});