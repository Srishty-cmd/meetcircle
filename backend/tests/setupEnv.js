// Runs before every test file. Tests use their own database and never touch the development data.
process.env.NODE_ENV = 'test';
process.env.MONGO_URI = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/meetcircle-test';
process.env.JWT_SECRET = 'test-secret-key-for-jest-only-123456';
process.env.CLIENT_URL = 'http://localhost:3000';
process.env.OPENAI_API_KEY = '';

if (!/test$/.test(new URL(process.env.MONGO_URI).pathname.slice(1))) {
  throw new Error('Refusing to run tests: the database name must end with "test".');
}
