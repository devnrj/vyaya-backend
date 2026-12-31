import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const docConfig = new DocumentBuilder()
    .setTitle('Service API')
    .setVersion('1.0')
    .build();

  const docFactory = () => SwaggerModule.createDocument(app, docConfig);

  SwaggerModule.setup('swagger', app, docFactory);

  app.enableShutdownHooks();

  const port = Number(process.env.PORT) || 8080;
  await app.listen(port, '0.0.0.0');
}

await bootstrap();