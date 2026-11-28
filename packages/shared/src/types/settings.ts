/**
 * Settings and platform configuration types.
 */

export interface TaxSettings {
  taxName: string;
  taxRate: number; // Percentage, e.g. 15 for 15%
  isEnabled: boolean;
  updatedAt?: string | null;
}

export interface UpdateTaxSettingsDto {
  taxName?: string | undefined;
  taxRate?: number | undefined;
  isEnabled?: boolean | undefined;
}

/**
 * Temporary Generic OTP fallback settings for regions experiencing email delivery issues.
 */
export interface GenericOtpSettings {
  isEnabled: boolean;
  otpCode: string;
  updatedAt?: string | null;
}

export interface UpdateGenericOtpSettingsDto {
  isEnabled?: boolean | undefined;
  otpCode?: string | undefined;
}
