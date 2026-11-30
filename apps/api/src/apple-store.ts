// StoreVerifier backed by Apple's official App Store Server Library. Production and Sandbox (TestFlight and App
// Review buy in Sandbox) are both accepted; each payload is verified by the verifier of its own environment, so
// a Sandbox transaction can never pass as Production. Online (OCSP) checks are off: the full chain to the
// pinned Apple Root CA - G3 is still verified offline, and quick input / purchase must not hang on OCSP.
import { Environment, SignedDataVerifier } from '@apple/app-store-server-library';
import { APPLE_ROOT_CA_G3 } from './apple-root.ts';
import type { StoreTransaction, StoreVerifier } from './routes/billing.ts';
import { StoreVerificationError } from './routes/billing.ts';

export const IOS_BUNDLE_ID = 'app.vioi.ios';

type Decoded = Awaited<ReturnType<SignedDataVerifier['verifyAndDecodeTransaction']>>;

function shape(t: Decoded): StoreTransaction {
  const env = t.environment === Environment.PRODUCTION ? 'Production' : t.environment === Environment.SANDBOX ? 'Sandbox' : null;
  if (!t.originalTransactionId || !t.productId || !env || typeof t.expiresDate !== 'number' || typeof t.signedDate !== 'number' || !t.type)
    throw new StoreVerificationError('incomplete transaction');
  return { originalTransactionId: t.originalTransactionId, productId: t.productId, environment: env, expiresAt: t.expiresDate,
    revokedAt: typeof t.revocationDate === 'number' ? t.revocationDate : null, signedAt: t.signedDate,
    appAccountToken: t.appAccountToken ?? null, type: String(t.type) };
}

/** Reads the environment claim before verification only to pick the verifier; that verifier then checks it. */
function claimedEnvironment(jws: string): string | undefined {
  try {
    const p = JSON.parse(Buffer.from(jws.split('.')[1] ?? '', 'base64url').toString('utf8')) as
      { environment?: string; data?: { environment?: string }; summary?: { environment?: string } };
    return p.environment ?? p.data?.environment ?? p.summary?.environment;
  } catch { return undefined; }
}

export class AppleStoreVerifier implements StoreVerifier {
  private prod: SignedDataVerifier;
  private sandbox: SignedDataVerifier;
  constructor(appAppleId: number) {
    const roots = [Buffer.from(APPLE_ROOT_CA_G3)];
    this.prod = new SignedDataVerifier(roots, false, Environment.PRODUCTION, IOS_BUNDLE_ID, appAppleId);
    this.sandbox = new SignedDataVerifier(roots, false, Environment.SANDBOX, IOS_BUNDLE_ID);
  }
  private pick(jws: string) { return claimedEnvironment(jws) === Environment.PRODUCTION ? this.prod : this.sandbox; }

  async transaction(jws: string): Promise<StoreTransaction> {
    return shape(await this.pick(jws).verifyAndDecodeTransaction(jws));
  }

  async notification(jws: string): Promise<StoreTransaction | null> {
    const v = this.pick(jws);
    const n = await v.verifyAndDecodeNotification(jws);
    const inner = n.data?.signedTransactionInfo;
    if (!inner) return null;
    const t = shape(await v.verifyAndDecodeTransaction(inner));
    if (t.environment !== (n.data?.environment === Environment.PRODUCTION ? 'Production' : 'Sandbox')) throw new StoreVerificationError('environment mismatch');
    return t;
  }
}
