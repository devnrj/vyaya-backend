import { ConfigService } from '@nestjs/config';
import { TwilioSmsService } from './twilio-sms.service.js';

describe('TwilioSmsService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends an authenticated Twilio message request', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 201 }));
    vi.stubGlobal('fetch', fetch);
    const service = new TwilioSmsService(
      new ConfigService({
        TWILIO_ACCOUNT_SID: 'AC123',
        TWILIO_AUTH_TOKEN: 'secret',
        TWILIO_FROM_NUMBER: '+15555550100',
      }),
    );

    await service.send('+919876543210', 'Invite code');

    const [url, options] = fetch.mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(url).toBe(
      'https://api.twilio.com/2010-04-01/Accounts/AC123/Messages.json',
    );
    expect(options.headers).toMatchObject({
      authorization: `Basic ${Buffer.from('AC123:secret').toString('base64')}`,
    });
    expect(options.body).toEqual(
      new URLSearchParams({
        To: '+919876543210',
        From: '+15555550100',
        Body: 'Invite code',
      }),
    );
  });

  it('reports missing Twilio configuration', () => {
    const service = new TwilioSmsService(new ConfigService({}));

    expect(() => service.assertConfigured()).toThrow(
      'Twilio SMS is not configured',
    );
  });
});
