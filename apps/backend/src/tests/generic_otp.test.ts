/**
 * OnTime Temporary Generic OTP Fallback Test Suite
 *
 * Verifies:
 * 1. SettingsService generic OTP matching, updates, and toggle off/on
 * 2. AuthService login OTP verification with generic OTP (with & without stored OtpCode)
 * 3. AuthService login OTP email failure resilience when generic OTP is enabled
 * 4. AuthService forgot-password OTP verify & reset with generic OTP + anti-enumeration
 * 5. AuthService registration OTP verification with generic OTP
 * 6. UsersService email-change old & new OTP verification with generic OTP
 * 7. Rejection of non-matching OTPs and rejection when generic OTP is disabled
 */

import assert from 'node:assert';
import crypto from 'node:crypto';
import { OtpPurpose, OrganisationStatus, UserRole } from '@ontime/shared';
import { prisma } from '../lib/prisma';
import { emailService } from '../lib/email.service';
import { settingsService } from '../modules/settings/service';
import { AuthService, AuthError } from '../modules/auth/service';
import { UsersService, UserError } from '../modules/users/service';

async function runTests() {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('🧪 RUNNING GENERIC OTP FALLBACK TESTS');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  let passed = 0;
  let failed = 0;

  function test(name: string, fn: () => void | Promise<void>) {
    return Promise.resolve()
      .then(fn)
      .then(() => {
        console.log(`  ✔ [PASS] ${name}`);
        passed++;
      })
      .catch((err) => {
        console.error(`  ❌ [FAIL] ${name}`);
        console.error(err);
        failed++;
      });
  }

  // In-memory store backing stubbed Prisma calls (offline unit test)
  let storedGenericOtpSetting: { isEnabled: boolean; otpCode: string; updatedAt: Date } | null =
    null;

  const sampleOrg = {
    id: 'org-1',
    name: 'Fiji Retail Ltd',
    email: 'retailer@fiji.com',
    status: OrganisationStatus.ACTIVE,
  };

  let sampleUser = {
    id: 'user-1',
    email: 'retailer@fiji.com',
    name: 'Fiji Retailer',
    mobile: '+679 1234567',
    passwordHash: '$2b$10$dummyhashvalue',
    role: UserRole.ADMIN,
    organisationId: 'org-1',
    isActive: true,
    mustChangePassword: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    organisation: sampleOrg,
  };

  const otpCodes: Array<{
    id: string;
    email: string;
    codeHash: string;
    purpose: OtpPurpose;
    expiresAt: Date;
    attempts: number;
    usedAt: Date | null;
    createdAt: Date;
  }> = [];

  const emailChangeRequests: Array<{
    id: string;
    userId: string;
    oldEmail: string;
    newEmail: string;
    oldEmailToken: string;
    newEmailOtpHash: string;
    oldEmailVerified: boolean;
    newEmailVerified: boolean;
    expiresAt: Date;
    confirmedAt: Date | null;
    createdAt: Date;
    user: typeof sampleUser;
  }> = [];

  // Save originals to restore on exit
  const origExecuteRawUnsafe = prisma.$executeRawUnsafe.bind(prisma);
  const origTransaction = prisma.$transaction.bind(prisma);
  const origGenericOtpSetting = prisma.genericOtpSetting;
  const origUser = prisma.user;
  const origOtpCode = prisma.otpCode;
  const origRefreshToken = prisma.refreshToken;
  const origEmailChangeRequest = prisma.emailChangeRequest;
  const origOrganisation = prisma.organisation;
  const origSendLoginOtpEmail = emailService.sendLoginOtpEmail.bind(emailService);
  const origEnqueueEmail = emailService.enqueueEmail.bind(emailService);

  // Stub Prisma delegates
  (prisma as any).$executeRawUnsafe = () => Promise.resolve(0);
  (prisma as any).genericOtpSetting = {
    findUnique: () => Promise.resolve(storedGenericOtpSetting),
    upsert: ({ create }: any) => {
      storedGenericOtpSetting = {
        isEnabled: create.isEnabled,
        otpCode: create.otpCode,
        updatedAt: new Date(),
      };
      return Promise.resolve(storedGenericOtpSetting);
    },
  };

  (prisma as any).user = {
    findUnique: ({ where }: any) => {
      if (where.email && where.email === sampleUser.email) return Promise.resolve(sampleUser);
      if (where.id && where.id === sampleUser.id) return Promise.resolve(sampleUser);
      return Promise.resolve(null);
    },
    update: ({ where, data }: any) => {
      if (where.id === sampleUser.id) {
        sampleUser = { ...sampleUser, ...data };
        return Promise.resolve(sampleUser);
      }
      return Promise.resolve(null);
    },
  };

  (prisma as any).otpCode = {
    findFirst: ({ where }: any) => {
      const matches = otpCodes.filter(
        (c) =>
          c.email === where.email &&
          c.purpose === where.purpose &&
          (where.usedAt === null ? c.usedAt === null : true) &&
          (!where.createdAt?.gt || c.createdAt > where.createdAt.gt),
      );
      return Promise.resolve(matches[matches.length - 1] ?? null);
    },
    create: ({ data }: any) => {
      const row = {
        id: `otp-${otpCodes.length + 1}`,
        email: data.email,
        codeHash: data.codeHash,
        purpose: data.purpose,
        expiresAt: data.expiresAt,
        attempts: 0,
        usedAt: null,
        createdAt: new Date(),
      };
      otpCodes.push(row);
      return Promise.resolve(row);
    },
    update: ({ where, data }: any) => {
      const row = otpCodes.find((c) => c.id === where.id);
      if (!row) return Promise.resolve(null);
      if (data.usedAt) row.usedAt = data.usedAt;
      if (data.attempts?.increment) row.attempts += data.attempts.increment;
      return Promise.resolve(row);
    },
    updateMany: ({ where, data }: any) => {
      let count = 0;
      for (const c of otpCodes) {
        if (
          c.email === where.email &&
          c.purpose === where.purpose &&
          (where.usedAt === null ? c.usedAt === null : true)
        ) {
          c.usedAt = data.usedAt;
          count++;
        }
      }
      return Promise.resolve({ count });
    },
  };

  (prisma as any).refreshToken = {
    create: ({ data }: any) => Promise.resolve({ id: 'rt-1', ...data }),
    updateMany: () => Promise.resolve({ count: 1 }),
  };

  (prisma as any).organisation = {
    updateMany: () => Promise.resolve({ count: 1 }),
  };

  (prisma as any).emailChangeRequest = {
    deleteMany: ({ where }: any) => {
      for (let i = emailChangeRequests.length - 1; i >= 0; i--) {
        if (emailChangeRequests[i]!.userId === where.userId) {
          emailChangeRequests.splice(i, 1);
        }
      }
      return Promise.resolve({ count: 1 });
    },
    create: ({ data }: any) => {
      const req = {
        id: `ecr-${emailChangeRequests.length + 1}`,
        userId: data.userId,
        oldEmail: data.oldEmail,
        newEmail: data.newEmail,
        oldEmailToken: data.oldEmailToken,
        newEmailOtpHash: data.newEmailOtpHash,
        oldEmailVerified: false,
        newEmailVerified: false,
        expiresAt: data.expiresAt,
        confirmedAt: null,
        createdAt: new Date(),
        user: sampleUser,
      };
      emailChangeRequests.push(req);
      return Promise.resolve(req);
    },
    findFirst: ({ where }: any) => {
      return Promise.resolve(
        emailChangeRequests.find(
          (r) =>
            (!where.userId || r.userId === where.userId) &&
            (where.oldEmailVerified === undefined ||
              r.oldEmailVerified === where.oldEmailVerified) &&
            (where.confirmedAt === null ? r.confirmedAt === null : true) &&
            (!where.newEmailOtpHash || r.newEmailOtpHash === where.newEmailOtpHash) &&
            (!where.expiresAt?.gt || r.expiresAt > where.expiresAt.gt),
        ) ?? null,
      );
    },
    findUnique: ({ where }: any) => {
      return Promise.resolve(
        emailChangeRequests.find((r) => r.oldEmailToken === where.oldEmailToken) ?? null,
      );
    },
    update: ({ where, data }: any) => {
      const req = emailChangeRequests.find((r) => r.id === where.id);
      if (req) Object.assign(req, data);
      return Promise.resolve(req ?? null);
    },
  };

  (prisma as any).$transaction = async (fn: (tx: any) => Promise<any>) => fn(prisma);
  (emailService as any).enqueueEmail = () => 'mock-queued';

  const authService = new AuthService();
  const usersService = new UsersService();

  try {
    await test('SettingsService defaults generic OTP to enabled (1234) and validates updates', async () => {
      const initial = await settingsService.getGenericOtpSettings();
      assert.strictEqual(initial.isEnabled, true);
      assert.strictEqual(initial.otpCode, '1234');
      assert.strictEqual(await settingsService.isGenericOtpMatch('1234'), true);
      assert.strictEqual(await settingsService.isGenericOtpMatch('0000'), false);

      await assert.rejects(
        () => settingsService.updateGenericOtpSettings({ otpCode: '12' }),
        /4-digit number/,
      );

      const updated = await settingsService.updateGenericOtpSettings({
        isEnabled: true,
        otpCode: '5678',
      });
      assert.strictEqual(updated.otpCode, '5678');
      assert.strictEqual(await settingsService.isGenericOtpMatch('5678'), true);
      assert.strictEqual(await settingsService.isGenericOtpMatch('1234'), false);

      // Reset to 1234 for remaining tests
      await settingsService.updateGenericOtpSettings({ isEnabled: true, otpCode: '1234' });
    });

    await test('AuthService verifyLoginOtp succeeds with generic OTP even without prior OtpCode', async () => {
      const res = await authService.verifyLoginOtp({
        email: sampleUser.email,
        otp: '1234',
      });
      assert.strictEqual(res.user.email, sampleUser.email);
      assert(res.tokens.accessToken, 'Access token should be issued');
    });

    await test('AuthService verifyLoginOtp still rejects wrong OTP (0000)', async () => {
      await assert.rejects(
        () => authService.verifyLoginOtp({ email: sampleUser.email, otp: '0000' }),
        (err: any) => err instanceof AuthError && err.statusCode === 400,
      );
    });

    await test('AuthService sendLoginOtp survives SMTP failure when generic OTP is enabled', async () => {
      (emailService as any).sendLoginOtpEmail = () =>
        Promise.reject(new Error('SMTP connection timed out in Fiji'));
      const res = await authService.sendLoginOtp(sampleUser.email);
      assert(res.expiresInSeconds > 0);
      (emailService as any).sendLoginOtpEmail = origSendLoginOtpEmail;
    });

    await test('AuthService verifyForgotPasswordOtp & resetPasswordWithOtp work with generic OTP', async () => {
      const verifyRes = await authService.verifyForgotPasswordOtp({
        email: sampleUser.email,
        otp: '1234',
      });
      assert.strictEqual(verifyRes.valid, true);

      // Nonexistent email still fails anti-enumeration check even with generic OTP
      await assert.rejects(
        () =>
          authService.verifyForgotPasswordOtp({
            email: 'missing@fiji.com',
            otp: '1234',
          }),
        (err: any) => err instanceof AuthError && err.statusCode === 400,
      );

      const oldHash = sampleUser.passwordHash;
      await authService.resetPasswordWithOtp({
        email: sampleUser.email,
        otp: '1234',
        newPassword: 'NewFijiPassword123!',
      });
      assert.notStrictEqual(sampleUser.passwordHash, oldHash);
    });

    await test('AuthService verifyRegistrationOtp works with generic OTP', async () => {
      const regVerify = await authService.verifyRegistrationOtp({
        email: sampleUser.email,
        otp: '1234',
      });
      assert.strictEqual(regVerify.valid, true);
      assert.strictEqual(regVerify.user.email, sampleUser.email);
    });

    await test('UsersService email change flow accepts generic OTP for both old and new email steps', async () => {
      const caller = {
        userId: sampleUser.id,
        email: sampleUser.email,
        role: UserRole.ADMIN,
        organisationId: sampleUser.organisationId,
      };

      const reqRes = await usersService.requestEmailChange(caller, 'new.fiji@fiji.com');
      assert(reqRes.expiresInSeconds > 0);

      const oldVerify = await usersService.verifyOldEmailOtp({
        otp: '1234',
        userId: sampleUser.id,
      });
      assert.strictEqual(oldVerify.newEmail, 'new.fiji@fiji.com');

      const confirmRes = await usersService.confirmEmailChange({
        otp: '1234',
        userId: sampleUser.id,
      });
      assert.strictEqual(confirmRes.email, 'new.fiji@fiji.com');
      assert.strictEqual(sampleUser.email, 'new.fiji@fiji.com');
    });

    await test('Disabling generic OTP stops accepting 1234 and still accepts real stored OTPs', async () => {
      await settingsService.updateGenericOtpSettings({ isEnabled: false });
      assert.strictEqual(await settingsService.isGenericOtpMatch('1234'), false);

      await assert.rejects(
        () => authService.verifyLoginOtp({ email: sampleUser.email, otp: '1234' }),
        (err: any) => err instanceof AuthError && err.statusCode === 400,
      );

      // Real OTP created in DB still succeeds when generic OTP is disabled
      const realOtp = '4921';
      const secret =
        process.env.JWT_SECRET || 'ontime_dev_secret_key_change_in_production_min_32_chars_long';
      const realHash = crypto
        .createHash('sha256')
        .update(realOtp + secret)
        .digest('hex');
      otpCodes.push({
        id: 'otp-real',
        email: sampleUser.email,
        codeHash: realHash,
        purpose: OtpPurpose.LOGIN,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        attempts: 0,
        usedAt: null,
        createdAt: new Date(),
      });

      const realLogin = await authService.verifyLoginOtp({
        email: sampleUser.email,
        otp: realOtp,
      });
      assert.strictEqual(realLogin.user.email, sampleUser.email);

      // Email change also rejects generic OTP when disabled
      const caller = {
        userId: sampleUser.id,
        email: sampleUser.email,
        role: UserRole.ADMIN,
        organisationId: sampleUser.organisationId,
      };
      await usersService.requestEmailChange(caller, 'another@fiji.com');
      await assert.rejects(
        () => usersService.verifyOldEmailOtp({ otp: '1234', userId: sampleUser.id }),
        (err: any) => err instanceof UserError && err.statusCode === 400,
      );
    });
  } finally {
    // Restore mocked delegates
    (prisma as any).$executeRawUnsafe = origExecuteRawUnsafe;
    (prisma as any).$transaction = origTransaction;
    (prisma as any).genericOtpSetting = origGenericOtpSetting;
    (prisma as any).user = origUser;
    (prisma as any).otpCode = origOtpCode;
    (prisma as any).refreshToken = origRefreshToken;
    (prisma as any).emailChangeRequest = origEmailChangeRequest;
    (prisma as any).organisation = origOrganisation;
    (emailService as any).sendLoginOtpEmail = origSendLoginOtpEmail;
    (emailService as any).enqueueEmail = origEnqueueEmail;
  }

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('❌ Test runner failed:', err);
  process.exit(1);
});
