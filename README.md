<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ pnpm install
```

## PostgreSQL and Prisma

Copy `.env.example` to `.env` and set `DATABASE_URL` to your PostgreSQL
connection string. Use a URL-encoded password and retain any SSL options
required by your database provider. The application connects at startup and
fails if the database is unavailable.

Run `pnpm run prisma:generate` after installing dependencies before starting
the application for the first time.

The Prisma schema is in `prisma/schema.prisma`. Add your models there, then
create and apply a development migration with `pnpm exec prisma migrate dev
--name init`. Run `pnpm exec prisma migrate deploy` to apply committed migrations
in production. Regenerate the client after schema changes with `pnpm run
prisma:generate`; build and test scripts also generate it automatically.

Seed five repeatable demo users into one `Vyaya Demo Group` with
`pnpm run db:seed`. The users have no password hashes and cannot sign in.

Import `PrismaModule` in a feature module and inject `PrismaService` to access
the shared Prisma client. The application closes the connection on shutdown.

## Authentication and API

Set `JWT_SECRET` in `.env` to a random secret of at least 32 bytes (for example,
generate one with `openssl rand -base64 32`), then apply migrations with
`pnpm exec prisma migrate deploy`. The password migration adds a nullable column;
existing users are preserved but cannot sign in until a password setup flow is
implemented.

Register with `POST /auth/register` using `name`, `email`, and `password` (at
least 12 characters). Sign in with `POST /auth/login` using `email` and
`password`; send the returned `accessToken` as `Authorization: Bearer <token>`.
Tokens expire after 15 minutes. There are no refresh tokens, email verification,
or password reset yet. Rate limits are in-memory and per instance; this setup is
not ready for production.

For local Swagger testing, set `NODE_ENV=development` and
`SWAGGER_DEFAULT_USER_EMAIL` to the email of an existing user. Requests without
a bearer token then use that user's identity; requests with a bearer token still
use normal JWT authentication. This fallback is limited to development and
test environments and the app refuses to start if it is configured elsewhere.

All endpoints below require authentication:

- Entity IDs and pagination cursors are UUIDs.
- `GET`, `PATCH /users/me`: view or update your profile (`name`, `avatarUrl`).
- `GET /users/me/balances`: your group balances and totals by currency. `owed` means others owe you; `owes` means you owe others. Totals keep currencies separate.
- `POST`, `GET /groups`; `GET`, `PATCH`, `DELETE /groups/:groupId`.
- `GET /groups/:groupId/balances`: each member's net balance in the group and `suggestedSettlements`, which nets everyone's expenses and recorded settlements into recommended debtor-to-creditor transfers.
- `GET /groups/:groupId/spending`: total expenses recorded in the group and expense count.
- `GET`, `POST /groups/:groupId/members`; `DELETE /groups/:groupId/members/:userId`.
- `GET`, `POST /groups/:groupId/expenses`; `GET`, `PUT`, `DELETE /groups/:groupId/expenses/:expenseId`.
- `GET`, `POST /groups/:groupId/settlements`; `DELETE /groups/:groupId/settlements/:settlementId`.
- `GET`, `POST /groups/:groupId/invites`; `DELETE /groups/:groupId/invites/:inviteId`.
- `POST /invites/redeem` with `{ "token": "..." }`.
- `GET /groups/:groupId/activities`.

Only group members can read group data; only the creator can change it or manage
members and invites. Invites are single-use; the token is returned only when
created. Deleting records referenced by history returns 409. A group creator
cannot be removed. Lists return at most 100 records in ascending ID order; pass
the last ID as `?after=...` for the next page (for members use `user.id`).

Group creators can invite selected mobile contacts with
`POST /groups/:groupId/invites/sms`, providing `countryCode` as an ISO
3166-1 alpha-2 code and up to 10 local `phoneNumbers`. For example:
`{ "countryCode": "IN", "phoneNumbers": ["9876543210"] }`. Numbers are
normalized to E.164 and duplicates in one request are sent only once. Set `SMS_PROVIDER` to `twilio` or `textbee` in `.env`. Twilio requires
`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM_NUMBER`. TextBee
requires `TEXTBEE_API_KEY`; optionally set `TEXTBEE_DEVICE_ID` to select a
specific phone (otherwise TextBee selects its default device).
Set `EXPO_DEV_SERVER_URL` to the phone-reachable Expo dev server URL, such as
`exp://192.168.1.10:8081`. Each SMS links to
`exp://<host>:<port>/--/register-user` with the group ID and single-use invite
token as query parameters. The app must handle that deep link, finish
registration, and redeem the token through `POST /invites/redeem`. The batch
response reports each number as accepted by the selected provider or failed;
failed invitations are revoked. Provider acceptance does not guarantee carrier
delivery.

Amounts are decimal strings with at most two fractional digits. An expense
requires `name`, `paidById`, `amount`, and `shares`, an array of
`{ "userId": "...", "amount": "..." }`. `shares` selects which group members
participate in that expense; it can include a subset of the group, and each
participant's amount can differ. Share amounts must sum exactly to the expense.
Payers, share recipients, and settlement participants must belong to the group.
A settlement requires `fromUserId`, `toUserId`, and `amount`.

The PostgreSQL API integration test runs only when `TEST_DATABASE_URL` points to
a dedicated test database with migrations applied. It writes test data; never
point it at a database containing data you need.

## Compile and run the project

```bash
# development
$ pnpm run start

# watch mode
$ pnpm run start:dev

# production mode
$ pnpm run start:prod
```

## Run tests

```bash
# unit tests
$ pnpm run test

# e2e tests
$ pnpm run test:e2e

# test coverage
$ pnpm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ pnpm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

To add it to this project, run this and approve the code it prints at [observe.nestjs.com/link](https://observe.nestjs.com/link) - signing up for free if you have no account:

```bash
$ npx @nestjs/observe link
```

It installs `@nestjs/observe`, wires it into `AppModule` and `main.ts`, and writes the app key and secret into `.env`, which every `nest start` script (`start`, `start:dev`, `start:debug`) then loads. In production, set `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment instead.

Or do it by hand:

```bash
$ pnpm install @nestjs/observe
```

Then follow the [setup guide](https://docs.nestjs.com/observability/sdk) - it takes a single import and an app key.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observe](https://observe.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
