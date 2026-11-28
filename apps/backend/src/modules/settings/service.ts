import crypto from 'crypto';
import { prisma } from '../../lib/prisma';
import { config } from '../../config/env';
import {
  type TaxSettings,
  type UpdateTaxSettingsDto,
  type GenericOtpSettings,
  type UpdateGenericOtpSettingsDto,
} from '@ontime/shared';

const GENERIC_OTP_CACHE_TTL_MS = 5000;

export class SettingsService {
  private cachedSettings: TaxSettings = {
    taxName: 'VAT',
    taxRate: 0,
    isEnabled: false,
    updatedAt: null,
  };
  private isInitialized = false;

  private cachedGenericOtpSettings: GenericOtpSettings = {
    isEnabled: config.genericOtpEnabled,
    otpCode: config.genericOtpCode,
    updatedAt: null,
  };
  private isGenericOtpInitialized = false;
  private genericOtpLoadedAt = 0;

  /**
   * Ensure the tax_settings table exists in PostgreSQL.
   */
  private async ensureTable(): Promise<void> {
    if (this.isInitialized) return;
    try {
      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "tax_settings" (
          "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'default',
          "taxName" TEXT NOT NULL DEFAULT 'VAT',
          "taxRate" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
          "isEnabled" BOOLEAN NOT NULL DEFAULT false,
          "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);
      this.isInitialized = true;
    } catch (err) {
      console.warn('[SettingsService] Table creation warning:', err);
    }
  }

  /**
   * Get current tax settings.
   */
  async getTaxSettings(): Promise<TaxSettings> {
    await this.ensureTable();
    try {
      const record = await prisma.taxSetting.findUnique({
        where: { id: 'default' },
      });

      if (!record) {
        // Return default / cached
        return this.cachedSettings;
      }

      this.cachedSettings = {
        taxName: record.taxName,
        taxRate: Number(record.taxRate),
        isEnabled: record.isEnabled,
        updatedAt: record.updatedAt.toISOString(),
      };

      return this.cachedSettings;
    } catch (err) {
      console.warn('[SettingsService] Failed to read tax settings, using cache:', err);
      return this.cachedSettings;
    }
  }

  /**
   * Update tax settings (Super Admin only).
   */
  async updateTaxSettings(input: UpdateTaxSettingsDto): Promise<TaxSettings> {
    await this.ensureTable();

    const current = await this.getTaxSettings();

    const newTaxName = input.taxName !== undefined ? input.taxName.trim() : current.taxName;
    const newTaxRate = input.taxRate !== undefined ? Number(input.taxRate) : current.taxRate;
    const newIsEnabled =
      input.isEnabled !== undefined ? Boolean(input.isEnabled) : current.isEnabled;

    try {
      const upserted = await prisma.taxSetting.upsert({
        where: { id: 'default' },
        create: {
          id: 'default',
          taxName: newTaxName,
          taxRate: newTaxRate,
          isEnabled: newIsEnabled,
        },
        update: {
          taxName: newTaxName,
          taxRate: newTaxRate,
          isEnabled: newIsEnabled,
        },
      });

      this.cachedSettings = {
        taxName: upserted.taxName,
        taxRate: Number(upserted.taxRate),
        isEnabled: upserted.isEnabled,
        updatedAt: upserted.updatedAt.toISOString(),
      };

      return this.cachedSettings;
    } catch (err) {
      console.error('[SettingsService] Failed to upsert tax settings:', err);
      // Update memory cache
      this.cachedSettings = {
        taxName: newTaxName,
        taxRate: newTaxRate,
        isEnabled: newIsEnabled,
        updatedAt: new Date().toISOString(),
      };
      return this.cachedSettings;
    }
  }

  /**
   * Calculate tax for order items taking tax-exempt (noVat) products into account.
   */
  async calculateOrderTax(
    items: Array<{
      unitPrice: number;
      quantity: number;
      noVat: boolean;
    }>,
    discountAmount: number = 0,
  ): Promise<{
    taxAmount: number;
    taxRate: number;
    taxName: string;
    taxableSubtotal: number;
  }> {
    const settings = await this.getTaxSettings();

    if (!settings.isEnabled || settings.taxRate <= 0) {
      return {
        taxAmount: 0,
        taxRate: 0,
        taxName: settings.taxName,
        taxableSubtotal: 0,
      };
    }

    const totalSubtotal = items.reduce((acc, it) => acc + it.unitPrice * it.quantity, 0);
    const taxableSubtotal = items
      .filter((it) => !it.noVat)
      .reduce((acc, it) => acc + it.unitPrice * it.quantity, 0);

    if (taxableSubtotal <= 0) {
      return {
        taxAmount: 0,
        taxRate: settings.taxRate,
        taxName: settings.taxName,
        taxableSubtotal: 0,
      };
    }

    // Deduct proportional discount from taxable base
    let taxableBase = taxableSubtotal;
    if (discountAmount > 0 && totalSubtotal > 0) {
      const proportionalDiscount = (discountAmount * taxableSubtotal) / totalSubtotal;
      taxableBase = Math.max(0, taxableSubtotal - proportionalDiscount);
    }

    const taxAmount = Math.round(((taxableBase * settings.taxRate) / 100) * 100) / 100;

    return {
      taxAmount,
      taxRate: settings.taxRate,
      taxName: settings.taxName,
      taxableSubtotal: Math.round(taxableSubtotal * 100) / 100,
    };
  }

  // ── Temporary Generic OTP Fallback ─────────────────────────────────

  /**
   * Ensure the generic_otp_settings table exists in PostgreSQL.
   */
  private async ensureGenericOtpTable(): Promise<void> {
    if (this.isGenericOtpInitialized) return;
    try {
      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "generic_otp_settings" (
          "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'default',
          "isEnabled" BOOLEAN NOT NULL DEFAULT true,
          "otpCode" TEXT NOT NULL DEFAULT '1234',
          "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);
      this.isGenericOtpInitialized = true;
    } catch (err) {
      console.warn('[SettingsService] Generic OTP table creation warning:', err);
    }
  }

  /**
   * Get current temporary generic OTP settings (with short TTL cache and env fallback).
   */
  async getGenericOtpSettings(): Promise<GenericOtpSettings> {
    if (
      this.genericOtpLoadedAt > 0 &&
      Date.now() - this.genericOtpLoadedAt < GENERIC_OTP_CACHE_TTL_MS
    ) {
      return this.cachedGenericOtpSettings;
    }

    await this.ensureGenericOtpTable();
    try {
      const record = await prisma.genericOtpSetting.findUnique({
        where: { id: 'default' },
      });

      this.genericOtpLoadedAt = Date.now();

      if (!record) {
        return this.cachedGenericOtpSettings;
      }

      this.cachedGenericOtpSettings = {
        isEnabled: record.isEnabled,
        otpCode: record.otpCode,
        updatedAt: record.updatedAt.toISOString(),
      };

      return this.cachedGenericOtpSettings;
    } catch (err) {
      this.genericOtpLoadedAt = Date.now();
      console.warn('[SettingsService] Failed to read generic OTP settings, using cache:', err);
      return this.cachedGenericOtpSettings;
    }
  }

  /**
   * Update temporary generic OTP settings (Super Admin only).
   */
  async updateGenericOtpSettings(input: UpdateGenericOtpSettingsDto): Promise<GenericOtpSettings> {
    await this.ensureGenericOtpTable();

    const current = await this.getGenericOtpSettings();
    const newIsEnabled =
      input.isEnabled !== undefined ? Boolean(input.isEnabled) : current.isEnabled;
    const newOtpCode = input.otpCode !== undefined ? input.otpCode.trim() : current.otpCode;

    if (!/^\d{4}$/.test(newOtpCode)) {
      throw new Error('Generic OTP code must be a 4-digit number');
    }

    try {
      const upserted = await prisma.genericOtpSetting.upsert({
        where: { id: 'default' },
        create: {
          id: 'default',
          isEnabled: newIsEnabled,
          otpCode: newOtpCode,
        },
        update: {
          isEnabled: newIsEnabled,
          otpCode: newOtpCode,
        },
      });

      this.cachedGenericOtpSettings = {
        isEnabled: upserted.isEnabled,
        otpCode: upserted.otpCode,
        updatedAt: upserted.updatedAt.toISOString(),
      };
      this.genericOtpLoadedAt = Date.now();

      return this.cachedGenericOtpSettings;
    } catch (err) {
      console.error('[SettingsService] Failed to upsert generic OTP settings:', err);
      this.cachedGenericOtpSettings = {
        isEnabled: newIsEnabled,
        otpCode: newOtpCode,
        updatedAt: new Date().toISOString(),
      };
      this.genericOtpLoadedAt = Date.now();
      return this.cachedGenericOtpSettings;
    }
  }

  /**
   * Return whether the temporary generic OTP fallback is currently enabled.
   */
  async isGenericOtpEnabled(): Promise<boolean> {
    const settings = await this.getGenericOtpSettings();
    return Boolean(settings.isEnabled && settings.otpCode);
  }

  /**
   * Constant-time check for whether a submitted OTP matches the active generic OTP.
   */
  async isGenericOtpMatch(submittedOtp: string | undefined | null): Promise<boolean> {
    if (!submittedOtp) return false;
    const settings = await this.getGenericOtpSettings();
    if (!settings.isEnabled || !settings.otpCode) return false;

    const providedBuf = Buffer.from(submittedOtp.trim(), 'utf8');
    const expectedBuf = Buffer.from(settings.otpCode.trim(), 'utf8');
    if (providedBuf.length === 0 || providedBuf.length !== expectedBuf.length) {
      return false;
    }

    return crypto.timingSafeEqual(providedBuf, expectedBuf);
  }
}

export const settingsService = new SettingsService();
