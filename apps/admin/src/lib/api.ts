import {
  type LoginCredentialsDto,
  type AuthTokens,
  type AuthResponse,
  type ChangePasswordDto,
  type ForgotPasswordDto,
  type ResetPasswordDto,
  type SendLoginOtpDto,
  type VerifyLoginOtpDto,
  type SendForgotPasswordOtpDto,
  type VerifyForgotPasswordOtpDto,
  type ResetPasswordWithOtpDto,
  type SendRegistrationOtpDto,
  type VerifyRegistrationOtpDto,
  type RegisterRetailerDto,
  type SendOtpResponse,
  type OnboardUserDto,
  type OnboardUserResponse,
  type InviteUserDto,
  type User,
  type Organisation,
  type BusinessDetails,
  type CreateOrganisationDto,
  type UpdateOrganisationDto,
  type UpdateBusinessDetailsDto,
  type Product,
  type CreateProductDto,
  type UpdateProductDto,
  type Category,
  type CreateCategoryDto,
  type UpdateCategoryDto,
  type OrganisationStatus,
  type Order,
  type OrderHistory,
  type CreateOrderDto,
  type ModifyOrderDto,
  type ApprovePartialOrderDto,
  type RejectPartialOrderDto,
  type UpdateOrderStatusDto,
  type CancelOrderDto,
  type OrderFilterParams,
  type OrderSummaryStats,
  type UploadedMediaFile,
  type UploadMediaResponse,
  type DraftOrder,
  type CreateDraftOrderDto,
  type UpdateDraftOrderDto,
  type AddDraftOrderItemDto,
  type UpdateDraftOrderItemDto,
  type BulkRemoveDraftOrderItemsDto,
  type DraftOrderFilterParams,
  type DeliveryAddress,
  type CreateAddressDto,
  type UpdateAddressDto,
  type NotificationPreference,
  type UpdateNotificationPreferenceDto,
  type SupportTicket,
  type CreateSupportTicketDto,
  type SupportTopicOption,
  type HelpArticle,
  type HelpCategorySummary,
  type HelpArticleFilterParams,
  type ActiveSession,
  type SignInActivityItem,
  type TwoFactorStatusResponse,
  type ToggleTwoFactorDto,
  type TeamSummary,
  type UpdateUserRoleDto,
  type UpdateUserStatusDto,
  type Coupon,
  type CreateCouponDto,
  type UpdateCouponDto,
  type ValidateCouponResponse,
  type Banner,
  type CreateBannerDto,
  type UpdateBannerDto,
  type CustomerOverallPurchaseHistory,
  type CustomerProductPurchaseHistory,
  type TaxSettings,
  type UpdateTaxSettingsDto,
  type GenericOtpSettings,
  type UpdateGenericOtpSettingsDto,
  type Cart,
  type CartItemInputDto,
  type CartPreviewDto,
  type CartPreviewResult,
  type UpdateCartDto,
  type CartCheckoutDto,
  type CartSaveDraftDto,
  UserRole,
} from '@ontime/shared';

import { API_BASE_URL, STORAGE_KEYS } from './config';

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

class ApiClient {
  private getAccessToken(): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
  }

  private getRefreshToken(): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN);
  }

  private setTokens(accessToken: string, refreshToken: string) {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, accessToken);
    localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, refreshToken);
  }

  private clearTokens() {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
    localStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
    localStorage.removeItem(STORAGE_KEYS.USER);
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {},
    retryWithRefresh = true,
  ): Promise<ApiResponse<T>> {
    const normalizedEndpoint = endpoint.startsWith('/v1/')
      ? endpoint.slice(3)
      : endpoint === '/v1'
        ? ''
        : endpoint.startsWith('/')
          ? endpoint
          : `/${endpoint}`;
    const url = `${API_BASE_URL}${normalizedEndpoint}`;
    const token = this.getAccessToken();

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const response = await fetch(url, {
        ...options,
        headers,
      });

      // Handle 401 Unauthorized by attempting to refresh token
      if (response.status === 401 && retryWithRefresh) {
        const refreshed = await this.refreshToken();
        if (refreshed) {
          return this.request<T>(endpoint, options, false);
        } else {
          this.clearTokens();
          if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
            window.location.href = '/login';
          }
        }
      }

      const json = (await response.json()) as ApiResponse<T>;
      if (!response.ok) {
        return {
          success: false,
          error: json.message || json.error || `HTTP error ${response.status}`,
        };
      }

      return json;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network connection failed';
      return {
        success: false,
        error: msg,
      };
    }
  }

  // ── Auth Endpoints ──────────────────────────────────────────

  async login(
    dto: LoginCredentialsDto,
  ): Promise<{ success: boolean; data?: AuthResponse; error?: string }> {
    const res = await this.request<AuthResponse>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify(dto),
      },
      false,
    );

    if (res.success && res.data?.tokens) {
      this.setTokens(res.data.tokens.accessToken, res.data.tokens.refreshToken);
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(res.data.user));
      }
    }

    return res;
  }

  async refreshToken(): Promise<boolean> {
    const refreshToken = this.getRefreshToken();
    if (!refreshToken) return false;

    try {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });

      if (!response.ok) return false;
      const json = (await response.json()) as ApiResponse<{ tokens: AuthTokens }>;
      if (json.success && json.data?.tokens) {
        this.setTokens(json.data.tokens.accessToken, json.data.tokens.refreshToken);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  async logout(): Promise<void> {
    const refreshToken = this.getRefreshToken();
    try {
      if (refreshToken) {
        await this.request(
          '/auth/logout',
          {
            method: 'POST',
            body: JSON.stringify({ refreshToken }),
          },
          false,
        );
      }
    } finally {
      this.clearTokens();
    }
  }

  async getMe(): Promise<{ success: boolean; data?: { user: User }; error?: string }> {
    return this.request<{ user: User }>('/auth/me');
  }

  async changePassword(
    dto: ChangePasswordDto,
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    return this.request('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  async forgotPassword(
    dto: ForgotPasswordDto,
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    return this.request(
      '/auth/forgot-password',
      {
        method: 'POST',
        body: JSON.stringify(dto),
      },
      false,
    );
  }

  async resetPassword(
    dto: ResetPasswordDto,
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    return this.request(
      '/auth/reset-password',
      {
        method: 'POST',
        body: JSON.stringify(dto),
      },
      false,
    );
  }

  // ── OTP Authentication ──────────────────────────────────────

  async sendLoginOtp(
    dto: SendLoginOtpDto,
  ): Promise<{ success: boolean; message?: string; data?: SendOtpResponse; error?: string }> {
    return this.request<SendOtpResponse>(
      '/auth/otp/login/send',
      {
        method: 'POST',
        body: JSON.stringify(dto),
      },
      false,
    );
  }

  async verifyLoginOtp(
    dto: VerifyLoginOtpDto,
  ): Promise<{ success: boolean; data?: AuthResponse; error?: string }> {
    const res = await this.request<AuthResponse>(
      '/auth/otp/login/verify',
      {
        method: 'POST',
        body: JSON.stringify(dto),
      },
      false,
    );

    if (res.success && res.data?.tokens) {
      this.setTokens(res.data.tokens.accessToken, res.data.tokens.refreshToken);
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(res.data.user));
      }
    }

    return res;
  }

  async sendForgotPasswordOtp(
    dto: SendForgotPasswordOtpDto,
  ): Promise<{ success: boolean; message?: string; data?: SendOtpResponse; error?: string }> {
    return this.request<SendOtpResponse>(
      '/auth/otp/forgot-password/send',
      {
        method: 'POST',
        body: JSON.stringify(dto),
      },
      false,
    );
  }

  async verifyForgotPasswordOtp(dto: VerifyForgotPasswordOtpDto): Promise<{
    success: boolean;
    message?: string;
    data?: { valid: boolean; message: string };
    error?: string;
  }> {
    return this.request<{ valid: boolean; message: string }>(
      '/auth/otp/forgot-password/verify',
      {
        method: 'POST',
        body: JSON.stringify(dto),
      },
      false,
    );
  }

  async resetPasswordWithOtp(
    dto: ResetPasswordWithOtpDto,
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    return this.request(
      '/auth/otp/forgot-password/reset',
      {
        method: 'POST',
        body: JSON.stringify(dto),
      },
      false,
    );
  }

  async registerRetailer(
    dto: RegisterRetailerDto,
  ): Promise<{ success: boolean; message?: string; data?: AuthResponse; error?: string }> {
    const res = await this.request<AuthResponse>(
      '/auth/register',
      {
        method: 'POST',
        body: JSON.stringify(dto),
      },
      false,
    );

    if (res.success && res.data?.tokens) {
      this.setTokens(res.data.tokens.accessToken, res.data.tokens.refreshToken);
      if (typeof window !== 'undefined') {
        localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(res.data.user));
      }
    }

    return res;
  }

  async sendRegistrationOtp(
    dto: SendRegistrationOtpDto,
  ): Promise<{ success: boolean; message?: string; data?: SendOtpResponse; error?: string }> {
    return this.request<SendOtpResponse>(
      '/auth/otp/register/send',
      {
        method: 'POST',
        body: JSON.stringify(dto),
      },
      false,
    );
  }

  async verifyRegistrationOtp(dto: VerifyRegistrationOtpDto): Promise<{
    success: boolean;
    message?: string;
    data?: { valid: boolean; message: string; user?: User };
    error?: string;
  }> {
    return this.request<{ valid: boolean; message: string; user?: User }>(
      '/auth/otp/register/verify',
      {
        method: 'POST',
        body: JSON.stringify(dto),
      },
      false,
    );
  }

  // ── Health Endpoint ─────────────────────────────────────────

  async checkHealth(): Promise<{
    success: boolean;
    data?: { status: string; uptime: number; timestamp: string };
    error?: string;
  }> {
    return this.request<{ status: string; uptime: number; timestamp: string }>(
      '/health',
      { method: 'GET' },
      false,
    );
  }

  // ── Organisations (Retailers) ───────────────────────────────

  async getOrganisations(params?: {
    page?: number | undefined;
    limit?: number | undefined;
    search?: string | undefined;
    status?: OrganisationStatus | undefined;
  }): Promise<{
    success: boolean;
    data?: {
      organisations: Organisation[];
      pagination: { total: number; page: number; limit: number; totalPages: number };
    };
    error?: string;
  }> {
    const query = new URLSearchParams();
    if (params?.page !== undefined) query.set('page', params.page.toString());
    if (params?.limit !== undefined) query.set('limit', params.limit.toString());
    if (params?.search) query.set('search', params.search);
    if (params?.status) query.set('status', params.status);

    const queryString = query.toString() ? `?${query.toString()}` : '';
    return this.request(`/organisations${queryString}`);
  }

  async getOrganisationById(
    id: string,
  ): Promise<{ success: boolean; data?: { organisation: Organisation }; error?: string }> {
    return this.request(`/organisations/${id}`);
  }

  async createOrganisation(
    dto: CreateOrganisationDto,
  ): Promise<{ success: boolean; data?: { organisation: Organisation }; error?: string }> {
    return this.request('/organisations', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  async updateOrganisation(
    id: string,
    dto: UpdateOrganisationDto,
  ): Promise<{ success: boolean; data?: { organisation: Organisation }; error?: string }> {
    return this.request(`/organisations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    });
  }

  async updateOrganisationStatus(
    id: string,
    status: OrganisationStatus,
  ): Promise<{ success: boolean; data?: { organisation: Organisation }; error?: string }> {
    return this.request(`/organisations/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  }

  async getBusinessDetails(
    organisationId?: string,
  ): Promise<{ success: boolean; data?: { businessDetails: BusinessDetails }; error?: string }> {
    const query = organisationId ? `?organisationId=${organisationId}` : '';
    return this.request(`/organisations/business-details${query}`);
  }

  async updateBusinessDetails(
    dto: UpdateBusinessDetailsDto,
    organisationId?: string,
  ): Promise<{ success: boolean; data?: { businessDetails: BusinessDetails }; error?: string }> {
    const query = organisationId ? `?organisationId=${organisationId}` : '';
    return this.request(`/organisations/business-details${query}`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    });
  }

  // ── Products ────────────────────────────────────────────────

  async getProducts(params?: {
    page?: number | undefined;
    limit?: number | undefined;
    search?: string | undefined;
    categoryId?: string | undefined;
    isActive?: boolean | undefined;
  }): Promise<{
    success: boolean;
    data?: {
      products: (Product & { category?: Category | null })[];
      pagination: { total: number; page: number; limit: number; totalPages: number };
    };
    error?: string;
  }> {
    const query = new URLSearchParams();
    if (params?.page !== undefined) query.set('page', params.page.toString());
    if (params?.limit !== undefined) query.set('limit', params.limit.toString());
    if (params?.search) query.set('search', params.search);
    if (params?.categoryId) query.set('categoryId', params.categoryId);
    if (params?.isActive !== undefined) query.set('isActive', String(params.isActive));

    const queryString = query.toString() ? `?${query.toString()}` : '';
    return this.request(`/products${queryString}`);
  }

  async getProduct(
    id: string,
  ): Promise<{ success: boolean; data?: { product: Product }; error?: string }> {
    return this.request(`/products/${id}`);
  }

  async createProduct(
    dto: CreateProductDto,
  ): Promise<{ success: boolean; data?: { product: Product }; error?: string }> {
    return this.request('/products', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  async updateProduct(
    id: string,
    dto: UpdateProductDto,
  ): Promise<{ success: boolean; data?: { product: Product }; error?: string }> {
    return this.request(`/products/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    });
  }

  async deleteProduct(id: string): Promise<{ success: boolean; message?: string; error?: string }> {
    return this.request(`/products/${id}`, {
      method: 'DELETE',
    });
  }

  // ── Categories ──────────────────────────────────────────────

  async getCategories(params?: {
    page?: number | undefined;
    limit?: number | undefined;
    search?: string | undefined;
  }): Promise<{
    success: boolean;
    data?: {
      categories: (Category & { _count?: { products: number }; productCount?: number })[];
      pagination?: { total: number; page: number; limit: number; totalPages: number };
    };
    error?: string;
  }> {
    const query = new URLSearchParams();
    if (params?.page !== undefined) query.set('page', params.page.toString());
    if (params?.limit !== undefined) query.set('limit', params.limit.toString());
    if (params?.search) query.set('search', params.search);

    const queryString = query.toString() ? `?${query.toString()}` : '';
    return this.request(`/categories${queryString}`);
  }

  async createCategory(
    dto: CreateCategoryDto,
  ): Promise<{ success: boolean; data?: { category: Category }; error?: string }> {
    return this.request('/categories', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  async updateCategory(
    id: string,
    dto: UpdateCategoryDto,
  ): Promise<{ success: boolean; data?: { category: Category }; error?: string }> {
    return this.request(`/categories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    });
  }

  async deleteCategory(
    id: string,
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    return this.request(`/categories/${id}`, {
      method: 'DELETE',
    });
  }

  // ── Users ───────────────────────────────────────────────────

  async getUsers(params?: {
    page?: number | undefined;
    limit?: number | undefined;
    search?: string | undefined;
    role?: UserRole | undefined;
    organisationId?: string | undefined;
    isActive?: boolean | undefined;
  }): Promise<{
    success: boolean;
    data?: {
      users: (User & { organisation?: Organisation | null })[];
      pagination: { total: number; page: number; limit: number; totalPages: number };
    };
    error?: string;
  }> {
    const query = new URLSearchParams();
    if (params?.page !== undefined) query.set('page', params.page.toString());
    if (params?.limit !== undefined) query.set('limit', params.limit.toString());
    if (params?.search) query.set('search', params.search);
    if (params?.role) query.set('role', params.role);
    if (params?.organisationId) query.set('organisationId', params.organisationId);
    if (params?.isActive !== undefined) query.set('isActive', String(params.isActive));

    const queryString = query.toString() ? `?${query.toString()}` : '';
    return this.request(`/users${queryString}`);
  }

  async onboardUser(
    dto: OnboardUserDto,
  ): Promise<{ success: boolean; message?: string; data?: OnboardUserResponse; error?: string }> {
    return this.request<OnboardUserResponse>(
      '/users/onboard',
      {
        method: 'POST',
        body: JSON.stringify(dto),
      },
      true,
    );
  }

  async inviteUser(
    dto: InviteUserDto,
  ): Promise<{ success: boolean; message?: string; data?: OnboardUserResponse; error?: string }> {
    return this.onboardUser(dto);
  }

  async adminUpdateUserEmail(
    userId: string,
    email: string,
  ): Promise<{ success: boolean; data?: { user: User }; message?: string; error?: string }> {
    return this.request(`/users/${userId}/email`, {
      method: 'PATCH',
      body: JSON.stringify({ email }),
    });
  }

  async requestEmailChange(
    newEmail: string,
  ): Promise<{ success: boolean; message?: string; otp?: string; error?: string }> {
    return this.request('/users/change-email/request', {
      method: 'POST',
      body: JSON.stringify({ newEmail }),
    });
  }

  async verifyOldEmailOtp(otp: string): Promise<{
    success: boolean;
    message?: string;
    newEmail?: string;
    otp?: string;
    error?: string;
  }> {
    return this.request('/users/change-email/verify-old', {
      method: 'POST',
      body: JSON.stringify({ otp }),
    });
  }

  async verifyOldEmailToken(
    tokenOrOtp: string,
    otp?: string,
  ): Promise<{ success: boolean; message?: string; newEmail?: string; error?: string }> {
    return this.request('/users/change-email/verify-old', {
      method: 'POST',
      body: JSON.stringify({ otp: otp || tokenOrOtp }),
    });
  }

  async confirmEmailChange(
    otp: string,
    token?: string,
  ): Promise<{ success: boolean; message?: string; email?: string; error?: string }> {
    return this.request('/users/change-email/confirm', {
      method: 'POST',
      body: JSON.stringify({ otp, token }),
    });
  }

  // ── Orders ──────────────────────────────────────────────────

  async getOrders(params?: OrderFilterParams): Promise<{
    success: boolean;
    data?: {
      orders: Order[];
      pagination: { total: number; page: number; limit: number; totalPages: number };
    };
    error?: string;
  }> {
    const query = new URLSearchParams();
    if (params?.page !== undefined) query.set('page', params.page.toString());
    if (params?.limit !== undefined) query.set('limit', params.limit.toString());
    if (params?.status) {
      if (Array.isArray(params.status)) {
        query.set('status', params.status.join(','));
      } else {
        query.set('status', params.status);
      }
    }
    if (params?.statuses) {
      if (Array.isArray(params.statuses)) {
        query.set('statuses', params.statuses.join(','));
      } else {
        query.set('statuses', params.statuses);
      }
    }
    if (params?.organisationId) query.set('organisationId', params.organisationId);
    if (params?.search) query.set('search', params.search);
    if (params?.startDate) query.set('startDate', params.startDate);
    if (params?.endDate) query.set('endDate', params.endDate);

    const queryString = query.toString() ? `?${query.toString()}` : '';
    return this.request(`/orders${queryString}`);
  }

  async getOrderById(id: string): Promise<{
    success: boolean;
    data?: { order: Order };
    error?: string;
  }> {
    return this.request(`/orders/${id}`);
  }

  async getOrderHistory(id: string): Promise<{
    success: boolean;
    data?: { history: OrderHistory[] };
    error?: string;
  }> {
    return this.request(`/orders/${id}/history`);
  }

  async createOrder(
    dto: CreateOrderDto,
  ): Promise<{ success: boolean; data?: { order: Order }; error?: string }> {
    return this.request('/orders', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  async modifyOrder(
    id: string,
    dto: ModifyOrderDto,
  ): Promise<{ success: boolean; message?: string; data?: { order: Order }; error?: string }> {
    return this.request(`/orders/${id}/modify`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    });
  }

  async approvePartialOrder(
    id: string,
    dto?: ApprovePartialOrderDto,
  ): Promise<{ success: boolean; message?: string; data?: { order: Order }; error?: string }> {
    return this.request(`/orders/${id}/approve-partial`, {
      method: 'POST',
      body: JSON.stringify(dto || {}),
    });
  }

  async rejectPartialOrder(
    id: string,
    dto?: RejectPartialOrderDto,
  ): Promise<{ success: boolean; message?: string; data?: { order: Order }; error?: string }> {
    return this.request(`/orders/${id}/reject-partial`, {
      method: 'POST',
      body: JSON.stringify(dto || {}),
    });
  }

  async updateOrderStatus(
    id: string,
    dto: UpdateOrderStatusDto,
  ): Promise<{ success: boolean; message?: string; data?: { order: Order }; error?: string }> {
    return this.request(`/orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    });
  }

  async cancelOrder(
    id: string,
    dto?: CancelOrderDto,
  ): Promise<{ success: boolean; message?: string; data?: { order: Order }; error?: string }> {
    return this.request(`/orders/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify(dto || {}),
    });
  }

  async getOrderStats(organisationId?: string): Promise<{
    success: boolean;
    data?: { stats: OrderSummaryStats };
    error?: string;
  }> {
    const queryString = organisationId
      ? `?organisationId=${encodeURIComponent(organisationId)}`
      : '';
    return this.request(`/orders/summary/stats${queryString}`);
  }

  // ── Media Upload (Super Admin) ─────────────────────────────

  async uploadMedia(
    files: File[] | FileList,
  ): Promise<{ success: boolean; data?: UploadMediaResponse; message?: string; error?: string }> {
    const formData = new FormData();
    const fileArray = Array.from(files);
    for (const file of fileArray) {
      formData.append('files', file);
    }

    const url = `${API_BASE_URL}/media/upload`;
    const token = this.getAccessToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: formData,
      });

      if (response.status === 401) {
        const refreshed = await this.refreshToken();
        if (refreshed) {
          const retryToken = this.getAccessToken();
          if (retryToken) headers['Authorization'] = `Bearer ${retryToken}`;
          const retryResponse = await fetch(url, {
            method: 'POST',
            headers,
            body: formData,
          });
          const retryJson = (await retryResponse.json()) as ApiResponse<UploadMediaResponse>;
          if (!retryResponse.ok) {
            return {
              success: false,
              error: retryJson.message || retryJson.error || `HTTP error ${retryResponse.status}`,
            };
          }
          return retryJson;
        } else {
          this.clearTokens();
          if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
            window.location.href = '/login';
          }
        }
      }

      const json = (await response.json()) as ApiResponse<UploadMediaResponse>;
      if (!response.ok) {
        return {
          success: false,
          error: json.message || json.error || `HTTP error ${response.status}`,
        };
      }

      return json;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Upload failed';
      return {
        success: false,
        error: msg,
      };
    }
  }

  async uploadSingleMedia(file: File): Promise<{
    success: boolean;
    data?: { file: UploadedMediaFile; url: string };
    message?: string;
    error?: string;
  }> {
    const res = await this.uploadMedia([file]);
    if (res.success && res.data && res.data.files && res.data.files.length > 0) {
      return {
        success: true,
        data: {
          file: res.data.files[0]!,
          url: res.data.files[0]!.url,
        },
      };
    }
    return {
      success: false,
      error: res.error || 'Failed to upload image',
    };
  }

  // ── Draft Orders ──────────────────────────────────────────

  async getDraftOrders(params: DraftOrderFilterParams = {}): Promise<
    ApiResponse<{
      draftOrders: DraftOrder[];
      pagination: { total: number; page: number; limit: number; totalPages: number };
    }>
  > {
    const searchParams = new URLSearchParams();
    if (params.page) searchParams.set('page', params.page.toString());
    if (params.limit) searchParams.set('limit', params.limit.toString());
    if (params.search) searchParams.set('search', params.search);
    if (params.startDate) searchParams.set('startDate', params.startDate);
    if (params.endDate) searchParams.set('endDate', params.endDate);

    const qs = searchParams.toString();
    return this.request<{
      draftOrders: DraftOrder[];
      pagination: { total: number; page: number; limit: number; totalPages: number };
    }>(`/v1/draft-orders${qs ? `?${qs}` : ''}`);
  }

  async getDraftOrderById(id: string): Promise<ApiResponse<{ draftOrder: DraftOrder }>> {
    return this.request<{ draftOrder: DraftOrder }>(`/v1/draft-orders/${id}`);
  }

  async createDraftOrder(
    dto: CreateDraftOrderDto,
  ): Promise<ApiResponse<{ draftOrder: DraftOrder }>> {
    return this.request<{ draftOrder: DraftOrder }>('/v1/draft-orders', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  async updateDraftOrder(
    id: string,
    dto: UpdateDraftOrderDto,
  ): Promise<ApiResponse<{ draftOrder: DraftOrder }>> {
    return this.request<{ draftOrder: DraftOrder }>(`/v1/draft-orders/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    });
  }

  async addItemToDraftOrder(
    draftOrderId: string,
    dto: AddDraftOrderItemDto,
  ): Promise<ApiResponse<{ draftOrder: DraftOrder }>> {
    return this.request<{ draftOrder: DraftOrder }>(`/v1/draft-orders/${draftOrderId}/items`, {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  async updateDraftOrderItem(
    draftOrderId: string,
    itemId: string,
    dto: UpdateDraftOrderItemDto,
  ): Promise<ApiResponse<{ draftOrder: DraftOrder }>> {
    return this.request<{ draftOrder: DraftOrder }>(
      `/v1/draft-orders/${draftOrderId}/items/${itemId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(dto),
      },
    );
  }

  async deleteDraftOrderItem(
    draftOrderId: string,
    itemId: string,
  ): Promise<ApiResponse<{ draftOrder: DraftOrder }>> {
    return this.request<{ draftOrder: DraftOrder }>(
      `/v1/draft-orders/${draftOrderId}/items/${itemId}`,
      {
        method: 'DELETE',
      },
    );
  }

  async bulkRemoveDraftOrderItems(
    draftOrderId: string,
    dto: BulkRemoveDraftOrderItemsDto,
  ): Promise<ApiResponse<{ draftOrder: DraftOrder }>> {
    return this.request<{ draftOrder: DraftOrder }>(
      `/v1/draft-orders/${draftOrderId}/items/bulk-remove`,
      {
        method: 'POST',
        body: JSON.stringify(dto),
      },
    );
  }

  async deleteDraftOrder(id: string): Promise<ApiResponse<null>> {
    return this.request<null>(`/v1/draft-orders/${id}`, {
      method: 'DELETE',
    });
  }

  async convertDraftOrder(
    id: string,
    overrides?: { notes?: string; deliveryAddress?: string },
  ): Promise<ApiResponse<{ order: Order }>> {
    return this.request<{ order: Order }>(`/v1/draft-orders/${id}/convert`, {
      method: 'POST',
      body: JSON.stringify(overrides || {}),
    });
  }

  // ── Delivery Addresses ────────────────────────────────────

  async getAddresses(): Promise<ApiResponse<{ addresses: DeliveryAddress[] }>> {
    return this.request<{ addresses: DeliveryAddress[] }>('/v1/addresses');
  }

  async getAddressById(id: string): Promise<ApiResponse<{ address: DeliveryAddress }>> {
    return this.request<{ address: DeliveryAddress }>(`/v1/addresses/${id}`);
  }

  async createAddress(dto: CreateAddressDto): Promise<ApiResponse<{ address: DeliveryAddress }>> {
    return this.request<{ address: DeliveryAddress }>('/v1/addresses', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  async updateAddress(
    id: string,
    dto: UpdateAddressDto,
  ): Promise<ApiResponse<{ address: DeliveryAddress }>> {
    return this.request<{ address: DeliveryAddress }>(`/v1/addresses/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    });
  }

  async setDefaultAddress(id: string): Promise<ApiResponse<{ address: DeliveryAddress }>> {
    return this.request<{ address: DeliveryAddress }>(`/v1/addresses/${id}/default`, {
      method: 'PATCH',
    });
  }

  async deleteAddress(id: string): Promise<ApiResponse<null>> {
    return this.request<null>(`/v1/addresses/${id}`, {
      method: 'DELETE',
    });
  }

  // ── Notification Preferences ──────────────────────────────

  async getNotificationPreferences(): Promise<
    ApiResponse<{ preferences: NotificationPreference }>
  > {
    return this.request<{ preferences: NotificationPreference }>('/v1/notifications/preferences');
  }

  async updateNotificationPreferences(
    dto: UpdateNotificationPreferenceDto,
  ): Promise<ApiResponse<{ preferences: NotificationPreference }>> {
    return this.request<{ preferences: NotificationPreference }>('/v1/notifications/preferences', {
      method: 'PUT',
      body: JSON.stringify(dto),
    });
  }

  // ── Support Tickets & Topics ──────────────────────────────

  async getSupportTopics(): Promise<ApiResponse<{ topics: SupportTopicOption[] }>> {
    return this.request<{ topics: SupportTopicOption[] }>('/v1/support/topics');
  }

  async createSupportTicket(
    dto: CreateSupportTicketDto,
  ): Promise<ApiResponse<{ ticket: SupportTicket }>> {
    return this.request<{ ticket: SupportTicket }>('/v1/support/tickets', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  async getSupportTickets(): Promise<ApiResponse<{ tickets: SupportTicket[] }>> {
    return this.request<{ tickets: SupportTicket[] }>('/v1/support/tickets');
  }

  async getSupportTicketById(id: string): Promise<ApiResponse<{ ticket: SupportTicket }>> {
    return this.request<{ ticket: SupportTicket }>(`/v1/support/tickets/${id}`);
  }

  // ── Help Center ───────────────────────────────────────────

  async getHelpCategories(): Promise<ApiResponse<{ categories: HelpCategorySummary[] }>> {
    return this.request<{ categories: HelpCategorySummary[] }>('/v1/help/categories');
  }

  async getHelpArticles(
    params?: HelpArticleFilterParams,
  ): Promise<ApiResponse<{ articles: HelpArticle[] }>> {
    const qs = new URLSearchParams();
    if (params?.category) qs.set('category', params.category);
    if (params?.search) qs.set('search', params.search);
    const queryString = qs.toString() ? `?${qs.toString()}` : '';
    return this.request<{ articles: HelpArticle[] }>(`/v1/help/articles${queryString}`);
  }

  async getHelpArticleById(idOrSlug: string): Promise<ApiResponse<{ article: HelpArticle }>> {
    return this.request<{ article: HelpArticle }>(`/v1/help/articles/${idOrSlug}`);
  }

  // ── Team & Permissions ────────────────────────────────────

  async getTeamOverview(): Promise<ApiResponse<TeamSummary>> {
    return this.request<TeamSummary>('/v1/users/team');
  }

  async updateUserRole(
    userId: string,
    dto: UpdateUserRoleDto,
  ): Promise<ApiResponse<{ user: User }>> {
    return this.request<{ user: User }>(`/v1/users/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    });
  }

  async updateUserStatus(
    userId: string,
    dto: UpdateUserStatusDto,
  ): Promise<ApiResponse<{ user: User }>> {
    return this.request<{ user: User }>(`/v1/users/${userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    });
  }

  async revokeInvitation(invitationId: string): Promise<ApiResponse<null>> {
    return this.request<null>(`/v1/users/invitations/${invitationId}`, {
      method: 'DELETE',
    });
  }

  // ── Security & Sessions ───────────────────────────────────

  async getActiveSessions(): Promise<ApiResponse<{ sessions: ActiveSession[] }>> {
    return this.request<{ sessions: ActiveSession[] }>('/v1/auth/sessions');
  }

  async revokeSession(sessionId: string): Promise<ApiResponse<null>> {
    return this.request<null>(`/v1/auth/sessions/${sessionId}`, {
      method: 'DELETE',
    });
  }

  async getSignInActivity(
    limit: number = 20,
  ): Promise<ApiResponse<{ activities: SignInActivityItem[] }>> {
    return this.request<{ activities: SignInActivityItem[] }>(
      `/v1/auth/sign-in-activity?limit=${limit}`,
    );
  }

  async getTwoFactorStatus(): Promise<ApiResponse<TwoFactorStatusResponse>> {
    return this.request<TwoFactorStatusResponse>('/v1/auth/2fa/status');
  }

  async toggleTwoFactor(
    dto: ToggleTwoFactorDto,
  ): Promise<ApiResponse<{ enabled: boolean; message: string }>> {
    return this.request<{ enabled: boolean; message: string }>('/v1/auth/2fa/toggle', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  // ── Coupons (Requirement 2.C) ──────────────────────────

  async getCoupons(params?: {
    page?: number;
    limit?: number;
    search?: string;
    isActive?: boolean;
    organisationId?: string;
    userId?: string;
  }): Promise<
    ApiResponse<{
      coupons: Coupon[];
      pagination: { total: number; page: number; limit: number; totalPages: number };
    }>
  > {
    const q = new URLSearchParams();
    if (params?.page) q.append('page', params.page.toString());
    if (params?.limit) q.append('limit', params.limit.toString());
    if (params?.search) q.append('search', params.search);
    if (params?.isActive !== undefined) q.append('isActive', params.isActive.toString());
    if (params?.organisationId) q.append('organisationId', params.organisationId);
    if (params?.userId) q.append('userId', params.userId);
    const queryStr = q.toString() ? `?${q.toString()}` : '';
    return this.request<{
      coupons: Coupon[];
      pagination: { total: number; page: number; limit: number; totalPages: number };
    }>(`/v1/coupons${queryStr}`);
  }

  async getCouponById(id: string): Promise<ApiResponse<{ coupon: Coupon }>> {
    return this.request<{ coupon: Coupon }>(`/v1/coupons/${id}`);
  }

  async createCoupon(dto: CreateCouponDto): Promise<ApiResponse<{ coupon: Coupon }>> {
    return this.request<{ coupon: Coupon }>('/v1/coupons', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  async updateCoupon(id: string, dto: UpdateCouponDto): Promise<ApiResponse<{ coupon: Coupon }>> {
    return this.request<{ coupon: Coupon }>(`/v1/coupons/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    });
  }

  async deleteCoupon(id: string): Promise<ApiResponse<null>> {
    return this.request<null>(`/v1/coupons/${id}`, {
      method: 'DELETE',
    });
  }

  async validateCoupon(
    code: string,
    orderAmount: number,
  ): Promise<ApiResponse<ValidateCouponResponse>> {
    return this.request<ValidateCouponResponse>('/v1/coupons/validate', {
      method: 'POST',
      body: JSON.stringify({ code, orderAmount }),
    });
  }

  // ── Banners (Requirement 5.A) ──────────────────────────

  async uploadBannerImage(file: File): Promise<{
    success: boolean;
    data?: { file: UploadedMediaFile; url: string };
    message?: string;
    error?: string;
  }> {
    const formData = new FormData();
    formData.append('file', file);

    const url = `${API_BASE_URL}/banners/upload`;
    const token = this.getAccessToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: formData,
      });

      if (response.status === 401) {
        const refreshed = await this.refreshToken();
        if (refreshed) {
          const retryToken = this.getAccessToken();
          if (retryToken) headers['Authorization'] = `Bearer ${retryToken}`;
          const retryResponse = await fetch(url, {
            method: 'POST',
            headers,
            body: formData,
          });
          const retryJson = (await retryResponse.json()) as ApiResponse<{
            file: UploadedMediaFile;
            url: string;
          }>;
          if (!retryResponse.ok) {
            return {
              success: false,
              error: retryJson.message || retryJson.error || `HTTP error ${retryResponse.status}`,
            };
          }
          return retryJson;
        } else {
          this.clearTokens();
          if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
            window.location.href = '/login';
          }
        }
      }

      const json = (await response.json()) as ApiResponse<{
        file: UploadedMediaFile;
        url: string;
      }>;
      if (!response.ok) {
        return {
          success: false,
          error: json.message || json.error || `HTTP error ${response.status}`,
        };
      }

      return json;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Banner image upload failed';
      return {
        success: false,
        error: msg,
      };
    }
  }

  async getBanners(activeOnly?: boolean): Promise<ApiResponse<{ banners: Banner[] }>> {
    const query = activeOnly ? '?activeOnly=true' : '';
    return this.request<{ banners: Banner[] }>(`/banners${query}`);
  }

  async getBannerById(id: string): Promise<ApiResponse<{ banner: Banner }>> {
    return this.request<{ banner: Banner }>(`/banners/${id}`);
  }

  async createBanner(dto: CreateBannerDto): Promise<ApiResponse<{ banner: Banner }>> {
    return this.request<{ banner: Banner }>('/banners', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  async updateBanner(id: string, dto: UpdateBannerDto): Promise<ApiResponse<{ banner: Banner }>> {
    return this.request<{ banner: Banner }>(`/banners/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    });
  }

  async deleteBanner(id: string): Promise<ApiResponse<null>> {
    return this.request<null>(`/banners/${id}`, {
      method: 'DELETE',
    });
  }

  async reorderBanners(ids: string[]): Promise<ApiResponse<null>> {
    return this.request<null>('/banners/reorder', {
      method: 'PUT',
      body: JSON.stringify({ ids }),
    });
  }

  // ── Reports (Requirement 2.D) ──────────────────────────

  async getCustomerOverallPurchaseHistory(
    organisationId: string,
  ): Promise<ApiResponse<CustomerOverallPurchaseHistory>> {
    return this.request<CustomerOverallPurchaseHistory>(
      `/v1/reports/purchase-history/overall/${organisationId}`,
    );
  }

  async getCustomerProductPurchaseHistory(
    organisationId: string,
  ): Promise<ApiResponse<CustomerProductPurchaseHistory>> {
    return this.request<CustomerProductPurchaseHistory>(
      `/v1/reports/purchase-history/product-wise/${organisationId}`,
    );
  }

  // ── Platform Settings (Tax Configuration) ───────────────

  async getTaxSettings(): Promise<ApiResponse<TaxSettings>> {
    return this.request<TaxSettings>('/settings/tax');
  }

  async updateTaxSettings(dto: UpdateTaxSettingsDto): Promise<ApiResponse<TaxSettings>> {
    return this.request<TaxSettings>('/settings/tax', {
      method: 'PUT',
      body: JSON.stringify(dto),
    });
  }

  async getGenericOtpSettings(): Promise<ApiResponse<GenericOtpSettings>> {
    return this.request<GenericOtpSettings>('/settings/generic-otp');
  }

  async updateGenericOtpSettings(
    dto: UpdateGenericOtpSettingsDto,
  ): Promise<ApiResponse<GenericOtpSettings>> {
    return this.request<GenericOtpSettings>('/settings/generic-otp', {
      method: 'PUT',
      body: JSON.stringify(dto),
    });
  }

  // ── Cart & Order Preview ─────────────────────────────────

  async getCartPreview(dto: CartPreviewDto): Promise<ApiResponse<CartPreviewResult>> {
    return this.request<CartPreviewResult>('/cart/preview', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  async getCart(): Promise<ApiResponse<{ cart: Cart }>> {
    return this.request<{ cart: Cart }>('/cart');
  }

  async addCartItem(dto: CartItemInputDto): Promise<ApiResponse<{ cart: Cart }>> {
    return this.request<{ cart: Cart }>('/cart/items', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  async updateCartItem(
    id: string,
    dto: { quantity: number },
  ): Promise<ApiResponse<{ cart: Cart }>> {
    return this.request<{ cart: Cart }>(`/cart/items/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    });
  }

  async removeCartItem(id: string): Promise<ApiResponse<{ cart: Cart }>> {
    return this.request<{ cart: Cart }>(`/cart/items/${id}`, {
      method: 'DELETE',
    });
  }

  async clearCart(): Promise<ApiResponse<{ cart: Cart }>> {
    return this.request<{ cart: Cart }>('/cart', {
      method: 'DELETE',
    });
  }

  async updateCart(dto: UpdateCartDto): Promise<ApiResponse<{ cart: Cart }>> {
    return this.request<{ cart: Cart }>('/cart', {
      method: 'PATCH',
      body: JSON.stringify(dto),
    });
  }

  async applyCartCoupon(couponCode: string): Promise<ApiResponse<{ cart: Cart }>> {
    return this.request<{ cart: Cart }>('/cart/coupon', {
      method: 'POST',
      body: JSON.stringify({ couponCode }),
    });
  }

  async removeCartCoupon(): Promise<ApiResponse<{ cart: Cart }>> {
    return this.request<{ cart: Cart }>('/cart/coupon', {
      method: 'DELETE',
    });
  }

  async checkoutCart(dto?: CartCheckoutDto): Promise<ApiResponse<{ order: Order }>> {
    return this.request<{ order: Order }>('/cart/checkout', {
      method: 'POST',
      body: JSON.stringify(dto || {}),
    });
  }

  async saveDraftCart(dto?: CartSaveDraftDto): Promise<ApiResponse<{ draftOrder: DraftOrder }>> {
    return this.request<{ draftOrder: DraftOrder }>('/cart/save-draft', {
      method: 'POST',
      body: JSON.stringify(dto || {}),
    });
  }
}

export const api = new ApiClient();
