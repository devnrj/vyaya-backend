import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class TextBeeSmsService {
  constructor(private readonly config: ConfigService) {}

  assertConfigured() {
    this.apiKey();
  }

  async send(to: string, message: string, idempotencyKey: string) {
    const apiKey = this.apiKey();
    const deviceId = this.config.get<string>('TEXTBEE_DEVICE_ID')?.trim();
    let response: Response;
    try {
      response = await fetch(
        'https://api.textbee.dev/api/v1/gateway/send-sms',
        {
          method: 'POST',
          headers: {
            'x-api-key': apiKey,
            'content-type': 'application/json',
            'Idempotency-Key': idempotencyKey,
          },
          body: JSON.stringify({
            recipients: [to],
            message,
            ...(deviceId ? { deviceId } : {}),
          }),
          signal: AbortSignal.timeout(10_000),
        },
      );
    } catch (error) {
      if (
        error instanceof TypeError ||
        (error instanceof DOMException && error.name === 'TimeoutError')
      ) {
        throw new ServiceUnavailableException('TextBee SMS request failed', {
          cause: error,
        });
      }
      throw error;
    }

    if (!response.ok) {
      throw new ServiceUnavailableException(
        `TextBee rejected the SMS request (HTTP ${response.status})`,
      );
    }
  }

  private apiKey() {
    const apiKey = this.config.get<string>('TEXTBEE_API_KEY')?.trim();
    if (!apiKey) {
      throw new ServiceUnavailableException(
        'TextBee SMS is not configured; set TEXTBEE_API_KEY',
      );
    }
    return apiKey;
  }
}
