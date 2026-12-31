import { Module } from '@nestjs/common';
import { SmsService } from './sms.service.js';
import { TextBeeSmsService } from './textbee-sms.service.js';
import { TwilioSmsService } from './twilio-sms.service.js';

@Module({
  providers: [SmsService, TextBeeSmsService, TwilioSmsService],
  exports: [SmsService],
})
export class SmsModule {}
