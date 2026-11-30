// Отдельная база для e2e-тестов (spec 10.3), путь относительно backend/.
// Её используют и конфиг Vitest, и global-setup.
export const TEST_DATABASE_FILE = 'test.db';
export const TEST_DATABASE_URL = `file:./${TEST_DATABASE_FILE}`;
