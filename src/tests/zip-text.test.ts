import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { extractArchive, extractTextFromZipBuffer } from "@/lib/safe-import/zip-text";

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZip(files: Array<{ name: string; content: string; store?: boolean }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const name = Buffer.from(file.name, "utf8");
    const raw = Buffer.from(file.content, "utf8");
    const compressed = file.store ? raw : deflateRawSync(raw);
    const crc = crc32(raw);
    const method = file.store ? 0 : 8;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    localParts.push(local, name, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, name);
    offset += local.length + name.length + compressed.length;
  }

  const cd = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, cd, eocd]);
}

describe("extractTextFromZipBuffer", () => {
  it("reads deflated markdown and text files as the source", () => {
    const zip = buildZip([
      {
        name: "docs/handbook.md",
        content: "# Labor service\n\n## Scope\n- Own client onboarding\n- File weekly reports\n\nBlocked: waiting on payroll export",
      },
      { name: "notes.txt", content: "Decision: keep the night shift roster in Kept." },
      { name: "image.png", content: "\x89PNG binary" },
    ]);

    const archive = extractTextFromZipBuffer(zip);
    expect(archive.files.map((file) => file.path)).toEqual([
      "docs/handbook.md",
      "notes.txt",
      "image.png",
    ]);
    expect(archive.files.find((file) => file.path.endsWith(".md"))?.extracted).toBe(true);
    expect(archive.files.find((file) => file.path.endsWith(".png"))?.extracted).toBe(false);
    expect(archive.text).toContain("Own client onboarding");
    expect(archive.text).toContain("night shift roster");
    expect(archive.text).toContain("--- FILE: docs/handbook.md ---");
  });

  it("extracts a loose markdown upload", () => {
    const archive = extractArchive("brief.md", Buffer.from("# Client brief\n\nStack is Next.js and Neon.", "utf8"));
    expect(archive.files[0]?.extracted).toBe(true);
    expect(archive.text).toContain("Next.js and Neon");
  });

  it("rejects an entry whose declared uncompressed size exceeds the per-file limit", () => {
    const zip = buildZip([{ name: "big.txt", content: "hello" }]);
    patchCentralUncompressedSizes(zip, 11 * 1024 * 1024);
    expect(() => extractTextFromZipBuffer(zip)).toThrow(/too large/);
  });

  it("rejects archives with too many entries", () => {
    const files = Array.from({ length: 2001 }, (_, i) => ({ name: `f${i}.txt`, content: "x" }));
    const zip = buildZip(files);
    expect(() => extractTextFromZipBuffer(zip)).toThrow(/too many entries/);
  });

  it("rejects archives whose total declared uncompressed size exceeds the limit", () => {
    const files = Array.from({ length: 6 }, (_, i) => ({ name: `f${i}.txt`, content: "x" }));
    const zip = buildZip(files);
    // 6 x 9 MB = 54 MB total; each entry is under the 10 MB per-file cap.
    patchCentralUncompressedSizes(zip, 9 * 1024 * 1024);
    expect(() => extractTextFromZipBuffer(zip)).toThrow(/too much data/);
  });

  it("does not extract an entry that expands beyond the per-file limit even if the header lies", () => {
    const zip = buildZip([{ name: "bomb.txt", content: "A".repeat(11 * 1024 * 1024) }]);
    patchCentralUncompressedSizes(zip, 1024);
    const archive = extractTextFromZipBuffer(zip);
    expect(archive.files[0]?.extracted).toBe(false);
    expect(archive.text).not.toContain("AAAA");
  });
});

function patchCentralUncompressedSizes(zip: Buffer, size: number): void {
  const eocd = zip.length - 22;
  const cdOffset = zip.readUInt32LE(eocd + 16);
  const count = zip.readUInt16LE(eocd + 10);
  let offset = cdOffset;
  for (let i = 0; i < count; i += 1) {
    const nameLength = zip.readUInt16LE(offset + 28);
    const extraLength = zip.readUInt16LE(offset + 30);
    const commentLength = zip.readUInt16LE(offset + 32);
    zip.writeUInt32LE(size, offset + 24);
    offset += 46 + nameLength + extraLength + commentLength;
  }
}
