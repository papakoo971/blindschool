// 재직증명서 파일 검사·암호화 저장·복호화·삭제.
// 원본은 디스크에 남기지 않는다. AES-256-GCM, 파일마다 새 IV, 인증 태그 포함.
// 저장 형식: [버전 1바이트][IV 12바이트][태그 16바이트][암호문]
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { storageDir } from "@/lib/storage";

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
const FORMAT_VERSION = 1;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const FILE_KEY_PATTERN = /^[a-f0-9]{32}\.bin$/;

export type FileCheck = { ok: true } | { ok: false; message: string };

/** PDF인지 내용으로 확인한다(확장자·브라우저가 보낸 형식은 믿지 않는다). */
export function checkPdf(bytes: Uint8Array): FileCheck {
  if (bytes.byteLength === 0) return { ok: false, message: "빈 파일이에요. 재직증명서 PDF를 골라 주세요." };
  if (bytes.byteLength > MAX_FILE_BYTES) {
    return { ok: false, message: "파일이 5MB보다 커요. 더 작은 PDF로 저장해 주세요." };
  }
  // PDF 규격상 처음 1024바이트 안에 "%PDF-1.7" 같은 머리말이 있어야 한다.
  const head = Buffer.from(bytes.subarray(0, 1024)).toString("latin1");
  if (!/%PDF-\d\.\d/.test(head)) return { ok: false, message: "PDF 파일만 낼 수 있어요." };
  return { ok: true };
}

function loadKey(): Buffer {
  const raw = process.env.VERIFICATION_FILE_KEY;
  if (!raw) throw new Error("VERIFICATION_FILE_KEY가 설정되지 않았습니다.");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("VERIFICATION_FILE_KEY는 32바이트(base64)여야 합니다.");
  return key;
}

export function encryptBytes(plain: Uint8Array, key = loadKey()): Buffer {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([Buffer.from([FORMAT_VERSION]), iv, cipher.getAuthTag(), body]);
}

export function decryptBytes(stored: Uint8Array, key = loadKey()): Buffer {
  const buf = Buffer.from(stored);
  if (buf[0] !== FORMAT_VERSION || buf.length < 1 + IV_BYTES + TAG_BYTES) {
    throw new Error("알 수 없는 파일 형식입니다.");
  }
  const iv = buf.subarray(1, 1 + IV_BYTES);
  const tag = buf.subarray(1 + IV_BYTES, 1 + IV_BYTES + TAG_BYTES);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(buf.subarray(1 + IV_BYTES + TAG_BYTES)), decipher.final()]);
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function verificationDir(): string {
  return path.join(storageDir(), "verification");
}

function filePath(fileKey: string): string {
  // 저장 이름은 우리가 만든 형식만 허용한다(경로 조작 방지).
  if (!FILE_KEY_PATTERN.test(fileKey)) throw new Error("잘못된 파일 이름입니다.");
  return path.join(verificationDir(), fileKey);
}

/** 암호화해 저장하고 저장 이름을 돌려준다. */
export async function storeVerificationFile(plain: Uint8Array): Promise<string> {
  const fileKey = `${randomBytes(16).toString("hex")}.bin`;
  await mkdir(verificationDir(), { recursive: true });
  await writeFile(filePath(fileKey), encryptBytes(plain), { flag: "wx", mode: 0o600 });
  return fileKey;
}

export async function readVerificationFile(fileKey: string): Promise<Buffer> {
  return decryptBytes(await readFile(filePath(fileKey)));
}

/** 없는 파일을 지워도 오류가 나지 않는다(재시도 안전). */
export async function deleteVerificationFile(fileKey: string): Promise<void> {
  await rm(filePath(fileKey), { force: true });
}
