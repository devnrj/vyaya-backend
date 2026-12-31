import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class TwilioSmsService {
  constructor(private readonly config: ConfigService) {}

  assertConfigured() {
    this.credentials();
  }

  async send(to: string, message: string) {
    const { accountSid, authToken, fromNumber } = this.credentials();
    let response: Response;
    try {
      response = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`,
            'content-type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({
            To: to,
            From: fromNumber,
            Body: message,
          }),
          signal: AbortSignal.timeout(10_000),
        },
      );
    } catch (error) {
      if (
        error instanceof TypeError ||
        (error instanceof DOMException && error.name === 'TimeoutError')
      ) {
        throw new ServiceUnavailableException('Twilio SMS request failed', {
          cause: error,
        });
      }
      throw error;
    }

    if (!response.ok) {
      throw new ServiceUnavailableException(
        `Twilio rejected the SMS request (HTTP ${response.status})`,
      );
    }
  }

  private credentials() {
    const accountSid = this.config.get<string>('TWILIO_ACCOUNT_SID')?.trim();
    const authToken = this.config.get<string>('TWILIO_AUTH_TOKEN')?.trim();
    const fromNumber = this.config.get<string>('TWILIO_FROM_NUMBER')?.trim();
    if (!accountSid || !authToken || !fromNumber) {
      throw new ServiceUnavailableException(
        'Twilio SMS is not configured; set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER',
      );
    }
    return { accountSid, authToken, fromNumber };
  }
}
