import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TextBeeSmsService } from './textbee-sms.service.js';
import { TwilioSmsService } from './twilio-sms.service.js';

@Injectable()
export class SmsService {
  private readonly selectedProvider: {
    assertConfigured(): void;
  };
  private readonly sendMessage: (
    to: string,
    message: string,
    idempotencyKey: string,
  ) => Promise<void>;

  constructor(
    config: ConfigService,
    twilio: TwilioSmsService,
    textbee: TextBeeSmsService,
  ) {
    const provider = config.get<string>('SMS_PROVIDER')?.trim().toLowerCase();
    if (!provider || provider === 'twilio') {
      this.selectedProvider = twilio;
      this.sendMessage = (to, message) => twilio.send(to, message);
    } else if (provider === 'textbee') {
      this.selectedProvider = textbee;
      this.sendMessage = (to, message, idempotencyKey) =>
        textbee.send(to, message, idempotencyKey);
    } else {
      throw new InternalServerErrorException(
        'SMS_PROVIDER must be either "twilio" or "textbee"',
      );
    }
  }

  assertConfigured() {
    this.selectedProvider.assertConfigured();
  }

  send(to: string, message: string, idempotencyKey: string) {
    return this.sendMessage(to, message, idempotencyKey);
  }
}
