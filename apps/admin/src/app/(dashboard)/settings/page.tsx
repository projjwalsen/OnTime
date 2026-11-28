'use client';

import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Server,
  AlertCircle,
  Key,
  Receipt,
  HelpCircle,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { api } from '../../../lib/api';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Badge } from '../../../components/ui/Badge';
import { useToast } from '../../../components/ui/Toast';
import { API_BASE_URL } from '../../../lib/config';

export default function SettingsPage() {
  const { user } = useAuth();
  const { success, error: toastError } = useToast();

  // Change Password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  // Tax & Billing Settings (Requirement 1.C & Admin Tax Application)
  const [taxName, setTaxName] = useState('VAT');
  const [taxRate, setTaxRate] = useState<number>(15);
  const [taxEnabled, setTaxEnabled] = useState<boolean>(true);
  const [taxLoading, setTaxLoading] = useState(true);
  const [savingTax, setSavingTax] = useState(false);

  // Temporary Generic OTP Fallback Settings
  const [genericOtpEnabled, setGenericOtpEnabled] = useState<boolean>(true);
  const [genericOtpCode, setGenericOtpCode] = useState<string>('1234');
  const [genericOtpLoading, setGenericOtpLoading] = useState(true);
  const [savingGenericOtp, setSavingGenericOtp] = useState(false);

  // Health Stats
  const [healthData, setHealthData] = useState<{
    status: string;
    uptime?: number;
    timestamp?: string;
  } | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);

  useEffect(() => {
    async function loadInitialData() {
      setHealthLoading(true);
      setTaxLoading(true);
      setGenericOtpLoading(true);
      try {
        const [healthRes, taxRes, genericOtpRes] = await Promise.all([
          api.checkHealth().catch(() => ({ success: false, data: null })),
          api.getTaxSettings().catch(() => ({ success: false, data: null })),
          api.getGenericOtpSettings().catch(() => ({ success: false, data: null })),
        ]);

        if (healthRes.success && healthRes.data) {
          setHealthData(healthRes.data);
        } else {
          setHealthData({ status: 'offline' });
        }

        if (taxRes.success && taxRes.data) {
          setTaxName(taxRes.data.taxName || 'VAT');
          setTaxRate(taxRes.data.taxRate ?? 0);
          setTaxEnabled(!!taxRes.data.isEnabled);
        }

        if (genericOtpRes.success && genericOtpRes.data) {
          setGenericOtpEnabled(!!genericOtpRes.data.isEnabled);
          setGenericOtpCode(genericOtpRes.data.otpCode || '1234');
        }
      } catch {
        setHealthData({ status: 'offline' });
      } finally {
        setHealthLoading(false);
        setTaxLoading(false);
        setGenericOtpLoading(false);
      }
    }

    void loadInitialData();
  }, []);

  const handleSaveTaxSettings = async (e: React.FormEvent) => {
    e.preventDefault();

    if (taxRate < 0 || taxRate > 100) {
      toastError('Tax rate must be between 0% and 100%');
      return;
    }

    setSavingTax(true);
    try {
      const res = await api.updateTaxSettings({
        taxName: taxName.trim() || 'VAT',
        taxRate: Number(taxRate),
        isEnabled: taxEnabled,
      });

      if (res.success) {
        success('Tax settings updated and applied across orders & checkout!');
        if (res.data) {
          setTaxName(res.data.taxName);
          setTaxRate(res.data.taxRate);
          setTaxEnabled(res.data.isEnabled);
        }
      } else {
        toastError(res.error || 'Failed to save tax settings');
      }
    } catch {
      toastError('An unexpected error occurred while saving tax settings');
    } finally {
      setSavingTax(false);
    }
  };

  const handleSaveGenericOtpSettings = async (e: React.FormEvent) => {
    e.preventDefault();

    const cleanedCode = genericOtpCode.trim();
    if (!/^\d{4}$/.test(cleanedCode)) {
      toastError('Generic OTP code must be a 4-digit number');
      return;
    }

    setSavingGenericOtp(true);
    try {
      const res = await api.updateGenericOtpSettings({
        isEnabled: genericOtpEnabled,
        otpCode: cleanedCode,
      });

      if (res.success) {
        success(
          genericOtpEnabled
            ? `Temporary generic OTP (${cleanedCode}) enabled for all verification flows!`
            : 'Temporary generic OTP fallback has been disabled.',
        );
        if (res.data) {
          setGenericOtpEnabled(res.data.isEnabled);
          setGenericOtpCode(res.data.otpCode);
        }
      } else {
        toastError(res.error || 'Failed to save generic OTP settings');
      }
    } catch {
      toastError('An unexpected error occurred while saving generic OTP settings');
    } finally {
      setSavingGenericOtp(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!currentPassword) {
      toastError('Please enter your current password');
      return;
    }

    if (newPassword.length < 8) {
      toastError('New password must be at least 8 characters long');
      return;
    }

    if (newPassword !== confirmPassword) {
      toastError('New passwords do not match');
      return;
    }

    setChangingPassword(true);
    try {
      const res = await api.changePassword({ currentPassword, newPassword });
      if (res.success) {
        success('Password updated successfully!');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        toastError(res.error || 'Failed to update password');
      }
    } catch {
      toastError('An unexpected error occurred while changing password');
    } finally {
      setChangingPassword(false);
    }
  };

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: '#0f172a' }}>
          Settings & Security
        </h1>
        <p style={{ fontSize: '0.875rem', color: '#64748b', marginTop: '2px' }}>
          Manage your distributor account credentials and check platform infrastructure
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
        {/* Left Column: Admin Profile & Security Form */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* Profile Card */}
          <Card>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                marginBottom: '1.25rem',
              }}
            >
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '10px',
                  backgroundColor: '#eff6ff',
                  color: '#2563eb',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <ShieldCheck size={24} />
              </div>
              <div>
                <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: '#0f172a' }}>
                  Distributor Profile
                </h3>
                <p style={{ fontSize: '0.8rem', color: '#64748b' }}>
                  Authenticated administrator session
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '8px 0',
                  borderBottom: '1px solid #f1f5f9',
                }}
              >
                <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Full Name</span>
                <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#0f172a' }}>
                  {user?.name || 'Distributor Admin'}
                </span>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '8px 0',
                  borderBottom: '1px solid #f1f5f9',
                }}
              >
                <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Email Address</span>
                <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#0f172a' }}>
                  {user?.email || 'admin@ontime.com'}
                </span>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '8px 0',
                  borderBottom: '1px solid #f1f5f9',
                }}
              >
                <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Access Role</span>
                <Badge variant="primary" showDot={false}>
                  SUPER_ADMIN
                </Badge>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0' }}>
                <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Account Scope</span>
                <span style={{ fontSize: '0.85rem', color: '#10b981', fontWeight: 600 }}>
                  Global Platform Access
                </span>
              </div>
            </div>
          </Card>

          {/* Change Password Card */}
          <Card>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                marginBottom: '1.25rem',
              }}
            >
              <Key size={20} color="#2563eb" />
              <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: '#0f172a' }}>
                Update Password
              </h3>
            </div>

            <form
              onSubmit={handleChangePassword}
              style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}
            >
              <Input
                label="Current Password"
                type="password"
                placeholder="Enter current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />

              <Input
                label="New Password (min 8 characters)"
                type="password"
                placeholder="Enter new password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />

              <Input
                label="Confirm New Password"
                type="password"
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />

              <Button
                type="submit"
                variant="primary"
                isLoading={changingPassword}
                style={{ width: 'auto', alignSelf: 'flex-start', marginTop: '0.5rem' }}
              >
                Update Password
              </Button>
            </form>
          </Card>
        </div>

        {/* Right Column: Platform Diagnostics & Environment */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* Tax & Billing Settings Card */}
          <Card>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '1.25rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '8px',
                    backgroundColor: '#eff6ff',
                    color: '#2563eb',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Receipt size={20} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: '#0f172a' }}>
                    Tax & VAT Configuration
                  </h3>
                  <p style={{ fontSize: '0.8rem', color: '#64748b' }}>
                    Configure the platform tax rate applied to non-exempt wholesale items
                  </p>
                </div>
              </div>
              <Badge variant={taxEnabled ? 'success' : 'warning'}>
                {taxEnabled ? 'Active' : 'Disabled'}
              </Badge>
            </div>

            {taxLoading ? (
              <div style={{ padding: '1.5rem', textAlign: 'center', color: '#64748b' }}>
                Loading tax configuration...
              </div>
            ) : (
              <form
                onSubmit={handleSaveTaxSettings}
                style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}
              >
                {/* Enable Tax Toggle */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 14px',
                    backgroundColor: taxEnabled ? '#f0fdf4' : '#f8fafc',
                    border: `1px solid ${taxEnabled ? '#bbf7d0' : '#e2e8f0'}`,
                    borderRadius: '8px',
                    cursor: 'pointer',
                  }}
                  onClick={() => setTaxEnabled(!taxEnabled)}
                >
                  <input
                    type="checkbox"
                    id="taxEnabled"
                    checked={taxEnabled}
                    onChange={(e) => setTaxEnabled(e.target.checked)}
                    style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                  />
                  <label
                    htmlFor="taxEnabled"
                    style={{
                      cursor: 'pointer',
                      fontSize: '0.875rem',
                      fontWeight: 600,
                      color: taxEnabled ? '#166534' : '#475569',
                    }}
                  >
                    Enable Tax / VAT calculation during order placement & checkout
                  </label>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <Input
                    label="Tax Label / Name"
                    placeholder="e.g. VAT or GST"
                    value={taxName}
                    onChange={(e) => setTaxName(e.target.value)}
                    required
                  />

                  <Input
                    label="Tax Rate Percentage (%)"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    placeholder="e.g. 15.00"
                    value={taxRate.toString()}
                    onChange={(e) => setTaxRate(parseFloat(e.target.value) || 0)}
                    required
                  />
                </div>

                {/* Exemption Rule Notice & Live Preview */}
                <div
                  style={{
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '8px',
                    padding: '12px 14px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      color: '#334155',
                      marginBottom: '8px',
                    }}
                  >
                    <HelpCircle size={15} color="#2563eb" />
                    <span>Tax Calculation Rules & Live Checkout Preview</span>
                  </div>
                  <p
                    style={{
                      fontSize: '0.785rem',
                      color: '#64748b',
                      margin: 0,
                      lineHeight: 1.45,
                    }}
                  >
                    Items marked with <strong>No VAT (Tax-Exempt)</strong> in the product catalog
                    are completely excluded from tax (0% tax applied).
                  </p>

                  <div
                    style={{
                      marginTop: '8px',
                      paddingTop: '8px',
                      borderTop: '1px dashed #cbd5e1',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                      fontSize: '0.8rem',
                    }}
                  >
                    <div
                      style={{ display: 'flex', justifyContent: 'space-between', color: '#64748b' }}
                    >
                      <span>Taxable Product ($100.00 subtotal):</span>
                      <span style={{ fontWeight: 600, color: taxEnabled ? '#0f172a' : '#94a3b8' }}>
                        +${((100 * (taxEnabled ? taxRate : 0)) / 100).toFixed(2)} ({taxName})
                      </span>
                    </div>
                    <div
                      style={{ display: 'flex', justifyContent: 'space-between', color: '#64748b' }}
                    >
                      <span>Tax-Exempt "No VAT" Product ($50.00):</span>
                      <span style={{ fontWeight: 600, color: '#10b981' }}>+$0.00 (Exempt)</span>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontWeight: 700,
                        color: '#0f172a',
                        paddingTop: '4px',
                        borderTop: '1px solid #e2e8f0',
                      }}
                    >
                      <span>Sample Order Grand Total:</span>
                      <span style={{ color: '#2563eb' }}>
                        ${(150 + (100 * (taxEnabled ? taxRate : 0)) / 100).toFixed(2)}
                      </span>
                    </div>
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  isLoading={savingTax}
                  style={{ width: 'auto', alignSelf: 'flex-start' }}
                >
                  Save & Apply Tax Settings
                </Button>
              </form>
            )}
          </Card>

          {/* Temporary Generic OTP Fallback Card */}
          <Card>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '1.25rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '8px',
                    backgroundColor: '#fef3c7',
                    color: '#d97706',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <ShieldAlert size={20} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: '#0f172a' }}>
                    Temporary Generic OTP Fallback
                  </h3>
                  <p style={{ fontSize: '0.8rem', color: '#64748b' }}>
                    Universal 4-digit OTP accepted across login, registration, password reset &
                    email change
                  </p>
                </div>
              </div>
              <Badge variant={genericOtpEnabled ? 'warning' : 'success'}>
                {genericOtpEnabled ? 'Fallback Active' : 'Disabled'}
              </Badge>
            </div>

            {genericOtpLoading ? (
              <div style={{ padding: '1.5rem', textAlign: 'center', color: '#64748b' }}>
                Loading generic OTP configuration...
              </div>
            ) : (
              <form
                onSubmit={handleSaveGenericOtpSettings}
                style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '10px 14px',
                    backgroundColor: genericOtpEnabled ? '#fffbeb' : '#f8fafc',
                    border: `1px solid ${genericOtpEnabled ? '#fde68a' : '#e2e8f0'}`,
                    borderRadius: '8px',
                    cursor: 'pointer',
                  }}
                  onClick={() => setGenericOtpEnabled(!genericOtpEnabled)}
                >
                  <input
                    type="checkbox"
                    id="genericOtpEnabled"
                    checked={genericOtpEnabled}
                    onChange={(e) => setGenericOtpEnabled(e.target.checked)}
                    style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                  />
                  <label
                    htmlFor="genericOtpEnabled"
                    style={{
                      cursor: 'pointer',
                      fontSize: '0.875rem',
                      fontWeight: 600,
                      color: genericOtpEnabled ? '#92400e' : '#475569',
                    }}
                  >
                    Allow temporary generic OTP across all verification flows
                  </label>
                </div>

                <Input
                  label="Generic OTP Code (4 digits)"
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  placeholder="e.g. 1234"
                  value={genericOtpCode}
                  onChange={(e) => setGenericOtpCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  required
                />

                <div
                  style={{
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fde68a',
                    borderRadius: '8px',
                    padding: '10px 12px',
                    fontSize: '0.785rem',
                    color: '#92400e',
                    lineHeight: 1.45,
                  }}
                >
                  Temporary workaround for email delivery issues (e.g., Fiji mail outages). Real
                  emailed OTPs continue to work normally. Disable this toggle once email delivery is
                  fully restored.
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  isLoading={savingGenericOtp}
                  style={{ width: 'auto', alignSelf: 'flex-start' }}
                >
                  Save Generic OTP Settings
                </Button>
              </form>
            )}
          </Card>

          <Card>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                marginBottom: '1.25rem',
              }}
            >
              <Server size={20} color="#2563eb" />
              <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: '#0f172a' }}>
                API & Environment Diagnostics
              </h3>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '8px 0',
                  borderBottom: '1px solid #f1f5f9',
                }}
              >
                <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Backend Base URL</span>
                <span style={{ fontSize: '0.825rem', fontFamily: 'monospace', color: '#0f172a' }}>
                  {API_BASE_URL}
                </span>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '8px 0',
                  borderBottom: '1px solid #f1f5f9',
                }}
              >
                <span style={{ fontSize: '0.85rem', color: '#64748b' }}>
                  Backend Service Status
                </span>
                {healthLoading ? (
                  <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Checking...</span>
                ) : healthData?.status === 'ok' ? (
                  <Badge variant="success">Operational</Badge>
                ) : (
                  <Badge variant="danger">Disconnected</Badge>
                )}
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '8px 0',
                  borderBottom: '1px solid #f1f5f9',
                }}
              >
                <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Uptime</span>
                <span style={{ fontSize: '0.85rem', color: '#0f172a' }}>
                  {healthData?.uptime ? `${Math.floor(healthData.uptime)} seconds` : '—'}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0' }}>
                <span style={{ fontSize: '0.85rem', color: '#64748b' }}>Security Architecture</span>
                <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#2563eb' }}>
                  Distributor-Only Gateway
                </span>
              </div>
            </div>
          </Card>

          <Card style={{ backgroundColor: '#eff6ff', border: '1px solid #bfdbfe' }}>
            <div style={{ display: 'flex', gap: '10px' }}>
              <AlertCircle size={20} color="#2563eb" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div>
                <h4 style={{ fontSize: '0.9rem', fontWeight: 600, color: '#1e40af' }}>
                  Security & Data Ownership Model
                </h4>
                <p
                  style={{
                    fontSize: '0.825rem',
                    color: '#1e3a8a',
                    marginTop: '4px',
                    lineHeight: 1.5,
                  }}
                >
                  This dashboard enforces multi-organisation isolation at the backend API layer.
                  Distributor Admins have global authority to onboard retailers, maintain master
                  catalogs, and supervise order flows.
                </p>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
