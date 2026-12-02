import { io } from 'socket.io-client';
import { PRODUCT_CATEGORIES, CLIENT_PRODUCTS_MASTER } from '../data/masterData';

// Determine Base URL (Dynamic environment support: Vite env or localhost default)
const isLocalhost = typeof window !== 'undefined' && (
  window.location.hostname === 'localhost' || 
  window.location.hostname === '127.0.0.1' ||
  window.location.hostname === ''
);

const BACKEND_ORIGIN = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) || (isLocalhost ? 'http://localhost:5000' : 'https://kanchivaram-cafe.onrender.com');
const API_BASE_URL = BACKEND_ORIGIN ? `${BACKEND_ORIGIN}/api` : 'https://kanchivaram-cafe.onrender.com/api';

// Socket.IO singleton instance
export const socket = io(BACKEND_ORIGIN || undefined, {
  autoConnect: true,
  reconnection: true,
  reconnectionAttempts: 5,
  reconnectionDelay: 2000,
  transports: ['websocket', 'polling']
});

socket.on('connect_error', (err) => {
  console.warn('[Socket.IO] Connection notice:', err.message);
});

// Helper to inject Bearer JWT auth token if available
export const getAuthHeaders = () => {
  const token = typeof window !== 'undefined'
    ? (localStorage.getItem('kanchivaram_auth_token') || sessionStorage.getItem('kanchivaram_auth_token'))
    : null;
  return token ? { 'Authorization': `Bearer ${token}` } : {};
};

export async function fetchDashboardStats(period = 'today', branchId = 'branch-1', startDate = '', endDate = '') {
  try {
    let url = `${API_BASE_URL}/dashboard/stats?period=${period}&branchId=${branchId}`;
    if (period === 'custom' && startDate && endDate) {
      url += `&startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`;
    }
    const res = await fetch(url, {
      headers: {
        'x-branch-id': branchId
      }
    });
    const json = await res.json();
    return json.data;
  } catch (err) {
    console.warn('[API] Backend server offline, using fallback state:', err);
    return null;
  }
}

export async function fetchProducts() {
  try {
    const res = await fetch(`${API_BASE_URL}/products`);
    const json = await res.json();
    if (json && json.products) return json;
    return { categories: PRODUCT_CATEGORIES, products: CLIENT_PRODUCTS_MASTER };
  } catch (err) {
    console.warn('[API] Backend server offline, using client master data:', err);
    return { categories: PRODUCT_CATEGORIES, products: CLIENT_PRODUCTS_MASTER };
  }
}

export async function createProduct(productPayload, branchId = 'branch-1') {
  try {
    const finalBranchId = productPayload?.branchId || branchId;
    const res = await fetch(`${API_BASE_URL}/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-branch-id': finalBranchId,
        ...getAuthHeaders()
      },
      body: JSON.stringify({ ...productPayload, branchId: finalBranchId })
    });
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = await res.json();
      if (!res.ok && json && json.error) {
        return { success: false, error: json.error };
      }
      return json;
    }
    const rawText = await res.text();
    if (!res.ok) {
      return { success: false, error: 'Unable to save menu item. Please check the server connection.' };
    }
    return { success: true, message: rawText };
  } catch (err) {
    console.warn('[API] Create product error:', err);
    return { success: false, error: 'Unable to save menu item. Please check the server connection.' };
  }
}

export async function updateProduct(productId, productPayload, branchId = 'branch-1') {
  try {
    const finalBranchId = productPayload?.branchId || branchId;
    const res = await fetch(`${API_BASE_URL}/products/${productId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-branch-id': finalBranchId,
        ...getAuthHeaders()
      },
      body: JSON.stringify({ ...productPayload, branchId: finalBranchId })
    });
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = await res.json();
      if (!res.ok && json && json.error) {
        return { success: false, error: json.error };
      }
      return json;
    }
    const rawText = await res.text();
    if (!res.ok) {
      return { success: false, error: 'Unable to update menu item. Please check the server connection.' };
    }
    return { success: true, message: rawText };
  } catch (err) {
    console.warn('[API] Update product error:', err);
    return { success: false, error: 'Unable to update menu item. Please check the server connection.' };
  }
}

export async function bulkUpdateProductPrices(items, branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/products/bulk-prices`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-branch-id': branchId,
        ...getAuthHeaders()
      },
      body: JSON.stringify({ items, branchId })
    });
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = await res.json();
      if (!res.ok && json && json.error) {
        return { success: false, error: json.error };
      }
      return json;
    }
    return { success: res.ok };
  } catch (err) {
    console.warn('[API] Bulk update product prices error:', err);
    return { success: false, error: 'Unable to update menu prices. Please check the server connection.' };
  }
}

export async function deleteProduct(productId, branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/products/${productId}`, {
      method: 'DELETE',
      headers: {
        'x-branch-id': branchId,
        ...getAuthHeaders()
      }
    });
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = await res.json();
      if (!res.ok && json && json.error) {
        return { success: false, error: json.error };
      }
      return json;
    }
    const rawText = await res.text();
    if (!res.ok) {
      return { success: false, error: 'Unable to remove menu item. Please check the server connection.' };
    }
    return { success: true, message: rawText };
  } catch (err) {
    console.warn('[API] Delete product error:', err);
    return { success: false, error: 'Unable to remove menu item. Please check the server connection.' };
  }
}


export async function createSaleTransaction(salePayload, branchId = 'branch-1') {
  try {
    const finalBranchId = salePayload?.branchId || branchId;
    const res = await fetch(`${API_BASE_URL}/sales`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'x-branch-id': finalBranchId,
        ...getAuthHeaders()
      },
      body: JSON.stringify({ ...salePayload, branchId: finalBranchId })
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Create sale error:', err);
    return { success: false, message: err.message };
  }
}

export async function fetchSales(period = 'today', branchId = 'branch-1', channel = 'ALL') {
  try {
    const url = `${API_BASE_URL}/sales?period=${period}&branchId=${branchId}&channel=${channel}`;
    const res = await fetch(url, {
      headers: { 
        'x-branch-id': branchId,
        ...getAuthHeaders()
      }
    });
    const json = await res.json();
    return json.sales || [];
  } catch (err) {
    console.warn('[API] Fetch sales error:', err);
    return [];
  }
}

export async function updateSaleStatus(saleId, status, branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/sales/${encodeURIComponent(saleId)}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-branch-id': branchId,
        ...getAuthHeaders()
      },
      body: JSON.stringify({ status })
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Update sale status error:', err);
    return { success: false, message: err.message };
  }
}

export async function fetchInventoryMaster(branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/inventory/master`, {
      headers: { 'x-branch-id': branchId }
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Fetch inventory master error:', err);
    return null;
  }
}

export async function fetchInventoryPurchases(branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/inventory/purchases?branchId=${encodeURIComponent(branchId)}`, {
      headers: { 'x-branch-id': branchId }
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Fetch purchases error:', err);
    return null;
  }
}

export async function fetchStockLedger(branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/inventory/ledger?branchId=${encodeURIComponent(branchId)}`, {
      headers: { 'x-branch-id': branchId }
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Fetch ledger error:', err);
    return null;
  }
}

export async function createPurchaseStockIn(purchasePayload, branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/inventory/purchases?branchId=${encodeURIComponent(branchId)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-branch-id': branchId
      },
      body: JSON.stringify({ ...purchasePayload, branchId })
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Create purchase stock in error:', err);
    return { success: false, message: err.message };
  }
}

export async function deleteInventoryPurchase(purchaseId, branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/inventory/purchases/${purchaseId}`, {
      method: 'DELETE',
      headers: {
        'x-branch-id': branchId
      }
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Delete purchase error:', err);
    return { success: false, message: err.message };
  }
}

export async function createInventoryItem(itemPayload, branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/inventory/items`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-branch-id': branchId
      },
      body: JSON.stringify(itemPayload)
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Create inventory item error:', err);
    return { success: false, message: err.message };
  }
}

export async function updateItemThreshold(itemId, minThreshold, branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/inventory/items/${itemId}/threshold`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-branch-id': branchId
      },
      body: JSON.stringify({ minThreshold: Number(minThreshold) })
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Update item threshold error:', err);
    return { success: false, message: err.message };
  }
}

export async function updateItemOpeningStock(itemId, openingStock, branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/inventory/items/${itemId}/opening-stock`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-branch-id': branchId
      },
      body: JSON.stringify({ openingStock: Number(openingStock) })
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Update item opening stock error:', err);
    return { success: false, message: err.message };
  }
}

export async function fetchCustomers(branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/customers`, {
      headers: {
        'x-branch-id': branchId
      }
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Fetch customers error:', err);
    return { success: false, customers: [] };
  }
}

export async function createCustomer(customerPayload, branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/customers`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-branch-id': branchId
      },
      body: JSON.stringify(customerPayload)
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Create customer error:', err);
    return { success: false, message: err.message };
  }
}

export async function deleteCustomer(customerId, branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/customers/${customerId}`, {
      method: 'DELETE',
      headers: {
        'x-branch-id': branchId
      }
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Delete customer error:', err);
    return { success: false, message: err.message };
  }
}

export async function fetchExpenses(branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/expenses`, {
      headers: {
        'x-branch-id': branchId
      }
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Fetch expenses error:', err);
    return { success: false, expenses: [] };
  }
}

export async function createExpense(expensePayload, branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/expenses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-branch-id': branchId
      },
      body: JSON.stringify(expensePayload)
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Create expense error:', err);
    return { success: false, message: err.message };
  }
}

export async function updateExpense(id, expensePayload, branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/expenses/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-branch-id': branchId
      },
      body: JSON.stringify(expensePayload)
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Update expense error:', err);
    return { success: false, message: err.message };
  }
}

export async function deleteExpense(id, branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/expenses/${id}`, {
      method: 'DELETE',
      headers: {
        'x-branch-id': branchId
      }
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Delete expense error:', err);
    return { success: false, message: err.message };
  }
}

export async function fetchDailyBalance(date, branchId = 'branch-1') {
  try {
    const query = date ? `?date=${encodeURIComponent(date)}` : '';
    const res = await fetch(`${API_BASE_URL}/expenses/daily-balance${query}`, {
      headers: {
        'x-branch-id': branchId
      }
    });
    if (!res.ok) {
      return { success: false, error: `HTTP ${res.status}` };
    }
    return await res.json();
  } catch (err) {
    console.warn('[API] Fetch daily balance error:', err);
    return { success: false, error: err.message };
  }
}

export async function saveDailyBalance(payload, branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/expenses/daily-balance`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-branch-id': branchId
      },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      return { success: false, error: `HTTP ${res.status}` };
    }
    return await res.json();
  } catch (err) {
    console.warn('[API] Save daily balance error:', err);
    return { success: false, error: err.message };
  }
}

export async function fetchDailyBalanceHistory(branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/expenses/daily-balance/history`, {
      headers: {
        'x-branch-id': branchId
      }
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Fetch daily balance history error:', err);
    return { success: false, records: [] };
  }
}

// -------------------------------------------------------------
// STAFF & SHIFTS API SERVICES (PostgreSQL Connected)
// -------------------------------------------------------------

export async function fetchStaff(branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/staff?branchId=${branchId}`, {
      headers: {
        'x-branch-id': branchId
      }
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Fetch staff error:', err);
    return { success: false, staff: [] };
  }
}

export async function createStaff(staffPayload, branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/staff`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-branch-id': branchId
      },
      body: JSON.stringify(staffPayload)
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Create staff error:', err);
    return { success: false, message: err.message };
  }
}

export async function updateStaff(id, staffPayload, branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/staff/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'x-branch-id': branchId
      },
      body: JSON.stringify(staffPayload)
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Update staff error:', err);
    return { success: false, message: err.message };
  }
}

export async function deleteStaff(id, branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/staff/${id}`, {
      method: 'DELETE',
      headers: {
        'x-branch-id': branchId
      }
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Delete staff error:', err);
    return { success: false, message: err.message };
  }
}

export async function fetchStoreSettings(branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/settings?branchId=${branchId}`, {
      headers: {
        'x-branch-id': branchId
      }
    });
    const json = await res.json();
    return json?.settings || null;
  } catch (err) {
    console.warn('[API] Fetch store settings error:', err);
    return null;
  }
}

export async function updateStoreSettings(settingsPayload, branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-branch-id': branchId
      },
      body: JSON.stringify({ ...settingsPayload, branchId })
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Update store settings error:', err);
    return { success: false, message: err.message };
  }
}

export async function fetchIntegrationSettings(branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/settings/integrations?branchId=${branchId}`, {
      headers: {
        'x-branch-id': branchId
      }
    });
    const json = await res.json();
    return json?.integrations || null;
  } catch (err) {
    console.warn('[API] Fetch integration settings error:', err);
    return null;
  }
}

export async function updateIntegrationSettings(payload, branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/settings/integrations`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'x-branch-id': branchId
      },
      body: JSON.stringify({ ...payload, branchId })
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Update integration settings error:', err);
    return { success: false, message: err.message };
  }
}

// ============================================================
// AUTHENTICATION API CLIENT
// ============================================================

export async function loginUserApi({ email, phone, password, branchId }) {
  try {
    const res = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, phone, password, branchId })
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Login request error (offline/fallback):', err.message);
    return null;
  }
}

export async function getCurrentUserApi(token) {
  try {
    if (!token) return null;
    const res = await fetch(`${API_BASE_URL}/auth/me`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Get current user error:', err.message);
    return null;
  }
}

export async function logoutUserApi() {
  try {
    const res = await fetch(`${API_BASE_URL}/auth/logout`, {
      method: 'POST'
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Logout request notice:', err.message);
    return { success: true };
  }
}

export async function requestPasswordOtpApi(phone) {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
    const res = await fetch(`${API_BASE_URL}/auth/forgot-password/request-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone }),
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    return await res.json();
  } catch (err) {
    console.warn('[API] Request OTP network notice (using fallback):', err.message);
    return null;
  }
}

export async function verifyPasswordOtpApi({ phone, otp }) {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
    const res = await fetch(`${API_BASE_URL}/auth/forgot-password/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone, otp }),
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    return await res.json();
  } catch (err) {
    console.warn('[API] Verify OTP network notice (using fallback):', err.message);
    return null;
  }
}

export async function resetPasswordApi({ resetToken, newPassword, confirmPassword }) {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);
    const res = await fetch(`${API_BASE_URL}/auth/forgot-password/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resetToken, newPassword, confirmPassword }),
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    return await res.json();
  } catch (err) {
    console.warn('[API] Reset password network notice (using fallback):', err.message);
    return null;
  }
}

export function getGoogleAuthRedirectUrl() {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${API_BASE_URL}/auth/google?origin=${encodeURIComponent(origin)}`;
}

export async function getGoogleAuthStatusApi() {
  try {
    const res = await fetch(`${API_BASE_URL}/auth/google/url`);
    return await res.json();
  } catch (err) {
    return { success: false, error: err.message };
  }
}

export async function sendChatbotQuery(query, branchId = 'branch-1') {
  try {
    const res = await fetch(`${API_BASE_URL}/chatbot/query`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-branch-id': branchId,
        ...getAuthHeaders()
      },
      body: JSON.stringify({ query, branchId })
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Chatbot query error:', err.message);
    return { success: false, error: err.message };
  }
}

export async function createStockOutTransaction(stockOutPayload, branchId = 'branch-1') {
  try {
    const finalBranchId = stockOutPayload?.branchId || branchId;
    const res = await fetch(`${API_BASE_URL}/inventory/stock-out`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-branch-id': finalBranchId,
        ...getAuthHeaders()
      },
      body: JSON.stringify({ ...stockOutPayload, branchId: finalBranchId })
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Create stock out error:', err);
    return { success: false, message: err.message };
  }
}

export async function sendSmsReceiptApi(sale, phoneNumber) {
  try {
    const res = await fetch(`${API_BASE_URL}/sales/send-receipt`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders()
      },
      body: JSON.stringify({ sale, customerPhone: phoneNumber })
    });
    return await res.json();
  } catch (err) {
    console.warn('[API] Send SMS receipt error:', err.message);
    return { success: false, message: err.message };
  }
}










