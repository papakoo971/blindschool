import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  MAX_FILE_BYTES,
  checkPdf,
  decryptBytes,
  deleteVerificationFile,
  encryptBytes,
  readVerificationFile,
  storeVerificationFile,
} from "./verification-file";

const pdf = Buffer.from("%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n", "latin1");

describe("checkPdf", () => {
  it("PDF 머리말이 있으면 통과", () => {
    expect(checkPdf(pdf)).toEqual({ ok: true });
  });
  it("빈 파일은 거부", () => {
    expect(checkPdf(new Uint8Array())).toMatchObject({ ok: false, message: expect.stringContaining("빈 파일") });
  });
  it("5MB 초과는 거부", () => {
    const big = Buffer.concat([pdf, Buffer.alloc(MAX_FILE_BYTES)]);
    expect(checkPdf(big)).toMatchObject({ ok: false, message: expect.stringContaining("5MB") });
  });
  it("확장자만 PDF인 이미지·문서는 거부", () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    expect(checkPdf(png)).toMatchObject({ ok: false, message: expect.stringContaining("PDF") });
    expect(checkPdf(Buffer.from("<html>%PDF</html>"))).toMatchObject({ ok: false });
  });
});

describe("암호화", () => {
  const key = randomBytes(32);

  it("암호문은 원본과 다르고 같은 키로 복호화된다", () => {
    const stored = encryptBytes(pdf, key);
    expect(stored.includes(pdf)).toBe(false);
    expect(decryptBytes(stored, key).equals(pdf)).toBe(true);
  });

  it("같은 파일도 매번 다른 암호문이 된다", () => {
    expect(encryptBytes(pdf, key).equals(encryptBytes(pdf, key))).toBe(false);
  });

  it("다른 키나 변조된 암호문은 복호화되지 않는다", () => {
    const stored = encryptBytes(pdf, key);
    expect(() => decryptBytes(stored, randomBytes(32))).toThrow();
    const tampered = Buffer.from(stored);
    tampered[tampered.length - 1] ^= 1;
    expect(() => decryptBytes(tampered, key)).toThrow();
  });
});

describe("파일 저장·삭제", () => {
  let dir: string;
  const prev = { STORAGE_DIR: process.env.STORAGE_DIR, KEY: process.env.VERIFICATION_FILE_KEY };

  beforeAll(() => {
    dir = mkdtempSync(path.join(tmpdir(), "bs-verif-"));
    process.env.STORAGE_DIR = dir;
    process.env.VERIFICATION_FILE_KEY = randomBytes(32).toString("base64");
  });
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
    process.env.STORAGE_DIR = prev.STORAGE_DIR;
    process.env.VERIFICATION_FILE_KEY = prev.KEY;
  });

  it("디스크에는 암호문만 남고, 읽으면 원본이 나온다", async () => {
    const key = await storeVerificationFile(pdf);
    const onDisk = readFileSync(path.join(dir, "verification", key));
    expect(onDisk.includes(Buffer.from("%PDF"))).toBe(false);
    expect((await readVerificationFile(key)).equals(pdf)).toBe(true);
  });

  it("삭제하면 파일이 사라지고, 두 번 지워도 오류가 없다", async () => {
    const key = await storeVerificationFile(pdf);
    await deleteVerificationFile(key);
    expect(existsSync(path.join(dir, "verification", key))).toBe(false);
    await expect(deleteVerificationFile(key)).resolves.toBeUndefined();
  });

  it("저장 이름 형식이 아니면 경로를 만들지 않는다", async () => {
    await expect(readVerificationFile("../../.env.local")).rejects.toThrow("잘못된 파일 이름");
    await expect(deleteVerificationFile("../x.bin")).rejects.toThrow("잘못된 파일 이름");
    expect(readdirSync(dir)).toEqual(["verification"]);
  });
});
