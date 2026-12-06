/**
 * Binary BufferWriter, BufferReader & PacketAssembler for VXA-OS Protocol.
 *
 * CRITICAL FRAMING ASYMMETRY IN VXA-OS:
 * - Client -> Server: NO length prefix! Raw [uint8 opcode][fields...]
 * - Server -> Client: Prefixed with [int16LE byteLength][payload of byteLength bytes]
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8');

export interface VxaTime {
  year: number;
  month: number;
  day: number;
  timestampMs: number;
}

export class BufferWriter {
  private chunks: Uint8Array[] = [];
  private totalLength = 0;

  writeByte(val: number): this {
    const b = new Uint8Array(1);
    b[0] = val & 0xff;
    this.chunks.push(b);
    this.totalLength += 1;
    return this;
  }

  writeBoolean(val: boolean): this {
    return this.writeByte(val ? 1 : 0);
  }

  writeShort(val: number): this {
    const b = new Uint8Array(2);
    new DataView(b.buffer).setInt16(0, val, true);
    this.chunks.push(b);
    this.totalLength += 2;
    return this;
  }

  writeInt(val: number): this {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setInt32(0, val, true);
    this.chunks.push(b);
    this.totalLength += 4;
    return this;
  }

  writeLong(val: bigint | number): this {
    const b = new Uint8Array(8);
    new DataView(b.buffer).setBigInt64(0, BigInt(val), true);
    this.chunks.push(b);
    this.totalLength += 8;
    return this;
  }

  writeFloat(val: number): this {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setFloat32(0, val, true);
    this.chunks.push(b);
    this.totalLength += 4;
    return this;
  }

  writeDouble(val: number): this {
    const b = new Uint8Array(8);
    new DataView(b.buffer).setFloat64(0, val, true);
    this.chunks.push(b);
    this.totalLength += 8;
    return this;
  }

  writeString(str: string): this {
    const encoded = textEncoder.encode(str);
    this.writeShort(encoded.byteLength);
    if (encoded.byteLength > 0) {
      this.chunks.push(encoded);
      this.totalLength += encoded.byteLength;
    }
    return this;
  }

  /**
   * Produces the raw unframed client->server packet (matching Client [VS] Buffer.rb).
   */
  toBytes(): Uint8Array {
    const out = new Uint8Array(this.totalLength);
    let offset = 0;
    for (const c of this.chunks) {
      out.set(c, offset);
      offset += c.byteLength;
    }
    return out;
  }
}

export class BufferReader {
  private view: DataView;
  private bytes: Uint8Array;
  private offset = 0;

  constructor(data: Uint8Array) {
    this.bytes = data;
    this.view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  }

  get remaining(): number {
    return this.bytes.byteLength - this.offset;
  }

  get eof(): boolean {
    return this.offset >= this.bytes.byteLength;
  }

  /**
   * Matches Ruby `str.bytes.shift` -> unsigned byte 0..255
   */
  readByte(): number {
    const v = this.view.getUint8(this.offset);
    this.offset += 1;
    return v;
  }

  readSignedByte(): number {
    const v = this.view.getInt8(this.offset);
    this.offset += 1;
    return v;
  }

  readBoolean(): boolean {
    return this.readByte() === 1;
  }

  readShort(): number {
    const v = this.view.getInt16(this.offset, true);
    this.offset += 2;
    return v;
  }

  readInt(): number {
    const v = this.view.getInt32(this.offset, true);
    this.offset += 4;
    return v;
  }

  readLong(): bigint {
    const v = this.view.getBigInt64(this.offset, true);
    this.offset += 8;
    return v;
  }

  readFloat(): number {
    const v = this.view.getFloat32(this.offset, true);
    this.offset += 4;
    return v;
  }

  readDouble(): number {
    const v = this.view.getFloat64(this.offset, true);
    this.offset += 8;
    return v;
  }

  readString(): string {
    const size = this.readShort();
    if (size <= 0) return '';
    const slice = this.bytes.subarray(this.offset, this.offset + size);
    this.offset += size;
    // Strip trailing ASCII spaces only if padded by 'A' unpack? Note: in Ruby unpack("A#{size}") strips trailing spaces/nulls!
    // Wait: let's check if VXA-OS names/messages ever rely on unpack("A#{size}"):
    // In Ruby `"A#{size}"` strips trailing null bytes AND trailing spaces, EXCEPT wait: chat messages don't end with spaces normally,
    // only trailing \0 if any. Let's strip trailing \0 only so intentional spaces are preserved while matching UTF-8 strings cleanly!
    let end = slice.byteLength;
    while (end > 0 && slice[end - 1] === 0) end--;
    return textDecoder.decode(slice.subarray(0, end));
  }

  readTime(): VxaTime {
    const year = this.readShort();
    const month = this.readByte();
    const day = this.readByte();
    const d = new Date(year, month - 1, day, 0, 0, 0, 0);
    return {
      year,
      month,
      day,
      timestampMs: d.getTime(),
    };
  }
}

/**
 * Reassembles Server -> Client TCP/WebSocket stream chunks where each message is
 * framed as: [int16LE payloadSize][payload of payloadSize bytes].
 */
export class PacketAssembler {
  private buffer = new Uint8Array(0);

  push(chunk: Uint8Array): Uint8Array[] {
    if (chunk.byteLength === 0) return [];
    if (this.buffer.byteLength === 0) {
      this.buffer = new Uint8Array(chunk);
    } else {
      const merged = new Uint8Array(this.buffer.byteLength + chunk.byteLength);
      merged.set(this.buffer, 0);
      merged.set(chunk, this.buffer.byteLength);
      this.buffer = merged;
    }

    const packets: Uint8Array[] = [];
    while (this.buffer.byteLength >= 2) {
      const view = new DataView(this.buffer.buffer, this.buffer.byteOffset, this.buffer.byteLength);
      const size = view.getInt16(0, true);
      if (size <= 0) {
        // Malformed empty frame; advance 2 bytes safely
        this.buffer = this.buffer.slice(2);
        continue;
      }
      if (this.buffer.byteLength < 2 + size) {
        break; // Wait for remaining bytes
      }
      const payload = this.buffer.slice(2, 2 + size);
      packets.push(payload);
      this.buffer = this.buffer.slice(2 + size);
    }
    return packets;
  }

  reset(): void {
    this.buffer = new Uint8Array(0);
  }
}
