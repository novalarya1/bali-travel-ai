import api from './api';

export const generateItinerary = async (payload) => {
  // payload berisi: { prompt, budget, duration, category }
  const response = await api.post('/itineraries/generate', payload);
  return response.data;
};

export const getItineraryHistory = async () => {
  const response = await api.get('/itineraries/history');
  return response.data;
};