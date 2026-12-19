
export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || '/api';

const DEVICE_ID_KEY = 'travel_ai_device_id';

/**
 * Mengambil atau membuat ID unik per perangkat/browser di localStorage
 * untuk membedakan kuota tamu antar device saat diakses lewat proxy/ngrok.
 */
export const getDeviceId = () => {
  try {
    let deviceId = localStorage.getItem(DEVICE_ID_KEY);
    if (deviceId && /^[a-zA-Z0-9_-]{16,64}$/.test(deviceId)) {
      return deviceId;
    }

    deviceId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`;

    localStorage.setItem(DEVICE_ID_KEY, deviceId);
    return deviceId;
  } catch {
    return '';
  }
};

/**
 * Fungsi utama untuk semua request API.
 * Token diprioritaskan dari parameter, kemudian localStorage.
 */
export const fetchAPI = async (endpoint, options = {}, customToken = null) => {
  const token = customToken || localStorage.getItem('token');
  const deviceId = getDeviceId();

  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(deviceId ? { 'X-Device-Id': deviceId } : {}),
    ...(options.headers || {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      credentials: 'same-origin',
      ...options,
      headers,
    });

    // Baca response JSON dengan aman.
    const data = await response.json().catch(() => null);

    // Tangani token expired atau tidak valid.
    if (response.status === 401 && token) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');

      // Beri tahu App.jsx jika token autentikasi sudah tidak valid.
      window.dispatchEvent(new Event('auth:expired'));
    }

    // Tangani semua HTTP error.
    if (!response.ok) {
      // Ambil error validasi Laravel jika tersedia.
      const firstError = data?.errors
        ? Object.values(data.errors).flat()[0]
        : null;

      const errorMessage =
        firstError ||
        data?.message ||
        data?.error ||
        `Permintaan gagal (${response.status}).`;

      const error = new Error(errorMessage);

      // Simpan informasi error untuk kebutuhan debugging.
      error.status = response.status;
      error.data = data;

      throw error;
    }

    return data;
  } catch (error) {
    // Bedakan error HTTP dengan error koneksi.
    if (error.status) {
      console.error(
        `API Error [${endpoint}] Status ${error.status}:`,
        error.message
      );
    } else {
      console.error(
        `Network/Server connection error [${endpoint}]:`,
        error.message
      );
    }

    throw error;
  }
};

/**
 * Generate itinerary.
 * POST /api/generate-itinerary
 */
export const generateItineraryAPI = async (payload, customToken = null) => {
  return fetchAPI(
    '/generate-itinerary',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    customToken
  );
};

/**
 * Mengirim pesan ke chatbot.
 * POST /api/chat
 */
export const sendChatMessageAPI = async (payload, customToken = null) => {
  return fetchAPI(
    '/chat',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    customToken
  );
};
