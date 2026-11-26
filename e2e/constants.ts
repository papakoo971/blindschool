// 일부러 닿지 않는 DB 주소를 준 서버. playwright.config.ts의 두 번째 webServer.
export const BROKEN_DB_BASE_URL = "http://127.0.0.1:3101";

export const BASE_URL = "http://127.0.0.1:3100";

// 테스트 회원 이메일은 모두 이 도메인. global-setup이 실행 전에 지운다.
export const E2E_EMAIL_DOMAIN = "e2e.test";

// 테스트 서버의 저장소(개발 메일함, 재직증명서 파일). 개발용 storage/와 섞이지 않게 따로 둔다.
export const E2E_STORAGE_DIR = "./storage/e2e";
