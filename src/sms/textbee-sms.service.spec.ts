import { ConfigService } from '@nestjs/config';
import { TextBeeSmsService } from './textbee-sms.service.js';

describe('TextBeeSmsService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends an authenticated message to the configured default device', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const service = new TextBeeSmsService(
      new ConfigService({ TEXTBEE_API_KEY: 'test-api-key' }),
    );

    await service.send('+919876543210', 'Invite code', 'invite-uuid');

    const [url, options] = fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.textbee.dev/api/v1/gateway/send-sms');
    expect(options.headers).toMatchObject({
      'x-api-key': 'test-api-key',
      'Idempotency-Key': 'invite-uuid',
    });
    expect(JSON.parse(options.body as string)).toEqual({
      recipients: ['+919876543210'],
      message: 'Invite code',
    });
  });

  it('includes a configured device ID when supplied', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const service = new TextBeeSmsService(
      new ConfigService({
        TEXTBEE_API_KEY: 'test-api-key',
        TEXTBEE_DEVICE_ID: 'device-id',
      }),
    );

    await service.send('+919876543210', 'Invite code', 'invite-uuid');

    const [, options] = fetch.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(options.body as string)).toMatchObject({
      deviceId: 'device-id',
    });
  });

  it('reports missing API key configuration', () => {
    const service = new TextBeeSmsService(new ConfigService({}));

    expect(() => service.assertConfigured()).toThrow(
      'TextBee SMS is not configured',
    );
  });
});
