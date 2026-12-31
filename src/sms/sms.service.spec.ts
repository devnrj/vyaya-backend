import { ConfigService } from '@nestjs/config';
import { TextBeeSmsService } from './textbee-sms.service.js';
import { SmsService } from './sms.service.js';
import { TwilioSmsService } from './twilio-sms.service.js';

describe('SmsService', () => {
  it('uses Twilio by default to preserve existing configuration', async () => {
    const twilio = {
      assertConfigured: vi.fn(),
      send: vi.fn().mockResolvedValue(undefined),
    };
    const textbee = {
      assertConfigured: vi.fn(),
      send: vi.fn().mockResolvedValue(undefined),
    };
    const service = new SmsService(
      new ConfigService({}),
      twilio as unknown as TwilioSmsService,
      textbee as unknown as TextBeeSmsService,
    );

    service.assertConfigured();
    await service.send('+15555550100', 'Invite', 'invite-uuid');

    expect(twilio.assertConfigured).toHaveBeenCalledOnce();
    expect(twilio.send).toHaveBeenCalledWith('+15555550100', 'Invite');
    expect(textbee.send).not.toHaveBeenCalled();
  });

  it('selects TextBee when configured', async () => {
    const twilio = {
      assertConfigured: vi.fn(),
      send: vi.fn().mockResolvedValue(undefined),
    };
    const textbee = {
      assertConfigured: vi.fn(),
      send: vi.fn().mockResolvedValue(undefined),
    };
    const service = new SmsService(
      new ConfigService({ SMS_PROVIDER: 'textbee' }),
      twilio as unknown as TwilioSmsService,
      textbee as unknown as TextBeeSmsService,
    );

    service.assertConfigured();
    await service.send('+15555550100', 'Invite', 'invite-uuid');

    expect(textbee.assertConfigured).toHaveBeenCalledOnce();
    expect(textbee.send).toHaveBeenCalledWith(
      '+15555550100',
      'Invite',
      'invite-uuid',
    );
    expect(twilio.send).not.toHaveBeenCalled();
  });
});
