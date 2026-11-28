/**
 * @ontime/shared
 *
 * Shared TypeScript types, enums, and constants for the OnTime platform.
 * This package contains NO business logic — only type contracts.
 */

// Enums & Role Predicates
export {
  UserRole,
  ORGANISATION_ROLES,
  INVITATION_ALLOWED_ROLES,
  INVITABLE_ROLES,
  isSuperAdmin,
  isAdmin,
  isStaff,
  isOrganisationUser,
  isDistributorAdmin,
  isOrganisationAdmin,
  isOrganisationStaff,
} from './enums/roles';

export { InvitationStatus } from './enums/invitation-status';
export { OrganisationStatus } from './enums/organisation-status';
export { OtpPurpose } from './enums/otp';
export {
  OrderStatus,
  isRetailerCancellable,
  isDistributorCancellable,
  ALLOWED_STATUS_TRANSITIONS,
} from './enums/order-status';
export { SupportTopic, TicketStatus } from './types/support';

// Types
export type { PaginationParams, PaginationMeta, PaginatedResult } from './types/pagination';
export type {
  Organisation,
  BusinessDetails,
  CreateOrganisationDto,
  UpdateOrganisationDto,
  UpdateBusinessDetailsDto,
  OrganisationFilterParams,
} from './types/organisation';
export type {
  User,
  AuthContext,
  InviteUserDto,
  OnboardUserDto,
  OnboardUserResponse,
  InvitationResponse,
  UserFilterParams,
  TeamInvitation,
  TeamSummary,
  UpdateUserRoleDto,
  UpdateUserStatusDto,
} from './types/user';
export type {
  Product,
  ProductTag,
  ProductVariant,
  ProductVariantDto,
  Category,
  CreateProductDto,
  UpdateProductDto,
  CreateCategoryDto,
  UpdateCategoryDto,
  CategoryFilterParams,
  ProductFilterParams,
} from './types/product';
export {
  resolveProductTag,
  PRESET_TAG_COLORS,
  DYNAMIC_TAG_PALETTES,
  calculateTierPrice,
} from './types/product';
export type {
  OrderItem,
  Order,
  OrderHistory,
  CreateOrderItemDto,
  CreateOrderDto,
  ModifyOrderItemDto,
  ModifyOrderDto,
  ApprovePartialOrderDto,
  RejectPartialOrderDto,
  UpdateOrderStatusDto,
  CancelOrderDto,
  OrderFilterParams,
  OrderSummaryStats,
} from './types/order';
export type {
  DraftOrder,
  DraftOrderItem,
  CreateDraftOrderDto,
  CreateDraftOrderItemDto,
  UpdateDraftOrderDto,
  AddDraftOrderItemDto,
  UpdateDraftOrderItemDto,
  BulkRemoveDraftOrderItemsDto,
  DraftOrderFilterParams,
} from './types/draft-order';
export type {
  Cart,
  CartItem,
  CartSummary,
  CartItemInputDto,
  CartPreviewDto,
  CartPreviewResult,
  UpdateCartDto,
  CartCheckoutDto,
  CartSaveDraftDto,
} from './types/cart';
export type {
  LoginCredentialsDto,
  AuthTokens,
  AuthResponse,
  RefreshTokenDto,
  ChangePasswordDto,
  AcceptInvitationDto,
  VerifyInvitationResponse,
  JwtPayload,
  ForgotPasswordDto,
  ResetPasswordDto,
  RegisterRetailerDto,
  SendOtpResponse,
  SendLoginOtpDto,
  VerifyLoginOtpDto,
  SendForgotPasswordOtpDto,
  VerifyForgotPasswordOtpDto,
  ResetPasswordWithOtpDto,
  SendRegistrationOtpDto,
  VerifyRegistrationOtpDto,
  RequestEmailChangeDto,
  VerifyOldEmailTokenDto,
  ConfirmEmailChangeDto,
  AdminUpdateEmailDto,
} from './types/auth';
export type { UploadedMediaFile, UploadMediaResponse } from './types/media';
export type { DeliveryAddress, CreateAddressDto, UpdateAddressDto } from './types/address';
export type { NotificationPreference, UpdateNotificationPreferenceDto } from './types/notification';
export type { SupportTicket, CreateSupportTicketDto, SupportTopicOption } from './types/support';
export type { HelpArticle, HelpCategorySummary, HelpArticleFilterParams } from './types/help';
export type {
  ActiveSession,
  SignInActivityItem,
  TwoFactorStatusResponse,
  ToggleTwoFactorDto,
} from './types/security';
export { DiscountType } from './types/coupon';
export type {
  Coupon,
  CreateCouponDto,
  UpdateCouponDto,
  ValidateCouponDto,
  ValidateCouponResponse,
} from './types/coupon';
export type { Banner, CreateBannerDto, UpdateBannerDto } from './types/banner';
export type {
  PurchaseHistoryItem,
  ProductPurchaseHistoryItem,
  CustomerOverallPurchaseHistory,
  CustomerProductPurchaseHistory,
} from './types/reports';
export type {
  TaxSettings,
  UpdateTaxSettingsDto,
  GenericOtpSettings,
  UpdateGenericOtpSettingsDto,
} from './types/settings';

// Constants
export {
  PLATFORM_NAME,
  API_VERSION,
  API_PREFIX,
  INVITATION_EXPIRY_DAYS,
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
} from './constants/index';
