import { API_ENDPOINTS, http, type ApiEnvelope } from '../lib/api';
import type { AuthSession, Locale, User } from '../types';

export type UpdateProfilePayload = {
  fullName: string;
  phone?: string;
  bio?: string;
  avatar?: string | null;
  coverUrl?: string | null;
};

export type PublicSeller = {
  id: string;
  fullName: string;
  phone?: string | null;
  avatar?: string | null;
  coverUrl?: string | null;
  bio?: string | null;
  listingsCount: number;
  trustBadgeApproved?: boolean;
  createdAt?: string;
};

export type PublicSellerAdsResponse = {
  items: import('../types').Listing[];
  total: number;
  page: number;
  limit: number;
};

export async function fetchPublicSeller(id: string) {
  const response = await http.get<ApiEnvelope<PublicSeller>>(API_ENDPOINTS.users.publicById(id));
  return response.data.data;
}

export async function fetchPublicSellerAds(id: string, params?: { page?: number; limit?: number }) {
  const response = await http.get<ApiEnvelope<PublicSellerAdsResponse>>(API_ENDPOINTS.users.publicAds(id), {
    params
  });
  return response.data.data;
}

export async function fetchCurrentUser() {
  const response = await http.get<ApiEnvelope<User>>(API_ENDPOINTS.users.me);
  return response.data.data;
}

export async function updateProfileRequest(payload: UpdateProfilePayload) {
  const response = await http.patch<ApiEnvelope<User>>(API_ENDPOINTS.users.me, payload);
  return response.data.data;
}

export async function changePasswordRequest(currentPassword: string, newPassword: string) {
  const response = await http.patch<ApiEnvelope<{ changed: boolean; tokens: AuthSession['tokens'] }>>(
    API_ENDPOINTS.users.changePassword,
    { currentPassword, newPassword }
  );
  return response.data.data;
}

export async function requestEmailChangeRequest(email: string, locale: Locale) {
  await http.post(API_ENDPOINTS.users.requestEmailChange, { email, locale });
}

export async function verifyEmailChangeRequest(email: string, code: string) {
  const response = await http.post<ApiEnvelope<AuthSession>>(API_ENDPOINTS.users.verifyEmailChange, {
    email,
    code
  });
  return response.data.data;
}

export async function requestPhoneVerificationRequest(
  phone: string,
  locale: Locale,
  channel: 'whatsapp' | 'sms' = 'whatsapp'
) {
  await http.post(API_ENDPOINTS.users.requestPhoneVerification, { phone, locale, channel });
}

export async function verifyPhoneRequest(phone: string, code: string) {
  await http.post(API_ENDPOINTS.users.verifyPhone, { phone, code });
}

export async function deleteAccountRequest() {
  await http.delete(API_ENDPOINTS.users.deleteMe);
}
