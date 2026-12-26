import type { AiAllowance } from './aiAllowance';

/**
 * Lightweight shared error classes extracted from `geminiService.ts`
 * so budget-Android routes like `Learner.tsx` don't statically bundle
 * the 195 KB AI service just for `instanceof RateLimitError`.
 */
export class RateLimitError extends Error {
  constructor(
    message = 'Daily AI limit reached. Please register or log in to continue.',
    public allowance?: AiAllowance
  ) {
    super(message);
    this.name = 'RateLimitError';
  }
}

export class SystemQuotaError extends Error {
  constructor(message = 'System is currently at capacity. Please try again later.') {
    super(message);
    this.name = 'SystemQuotaError';
  }
}
