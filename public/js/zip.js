"use strict";
/* Minimalny czytnik ZIP bez bibliotek.
   Czyta tylko katalog archiwum i wybrane pliki, kawałek po kawałku (File.slice),
   więc nawet wielogigabajtowy eksport ze zdjęciami nie trafia w całości do pamięci.
   Rozpakowanie: wbudowany DecompressionStream('deflate-raw'). Obsługuje ZIP64. */
const Zip = (() => {
  const SIG_EOCD = 0x06054b50, SIG_Z64_LOC = 0x07064b50, SIG_Z64_EOCD = 0x06064b50, SIG_CD = 0x02014b50, SIG_LOCAL = 0x04034b50;
  const u64 = (dv, o) => dv.getUint32(o, true) + dv.getUint32(o + 4, true) * 2 ** 32;
  const read = async (file, start, len) => new DataView(await file.slice(start, start + len).arrayBuffer());
  const supported = typeof DecompressionStream === 'function' && (() => { try { new DecompressionStream('deflate-raw'); return true; } catch { return false; } })();

  async function list(file){
    const size = file.size, tailLen = Math.min(size, 65536 + 22);
    const tail = await read(file, size - tailLen, tailLen);
    let e = -1;
    for (let i = tailLen - 22; i >= 0; i--) if (tail.getUint32(i, true) === SIG_EOCD){ e = i; break; }
    if (e < 0) throw new Error('To nie wygląda na poprawny plik .zip (może jest uszkodzony albo niepobrany do końca).');
    let count = tail.getUint16(e + 10, true), cdSize = tail.getUint32(e + 12, true), cdOff = tail.getUint32(e + 16, true);
    if (count === 0xffff || cdSize === 0xffffffff || cdOff === 0xffffffff){
      const locPos = size - tailLen + e - 20;
      const loc = await read(file, locPos, 20);
      if (loc.getUint32(0, true) !== SIG_Z64_LOC) throw new Error('Nieobsługiwany format ZIP64.');
      const z = await read(file, u64(loc, 8), 56);
      if (z.getUint32(0, true) !== SIG_Z64_EOCD) throw new Error('Uszkodzony katalog ZIP64.');
      count = u64(z, 32); cdSize = u64(z, 40); cdOff = u64(z, 48);
    }
    const cd = await read(file, cdOff, cdSize), dec = new TextDecoder();
    const out = [];
    for (let p = 0, n = 0; n < count && p + 46 <= cd.byteLength; n++){
      if (cd.getUint32(p, true) !== SIG_CD) break;
      const flags = cd.getUint16(p + 8, true), method = cd.getUint16(p + 10, true);
      let comp = cd.getUint32(p + 20, true), uncomp = cd.getUint32(p + 24, true), off = cd.getUint32(p + 42, true);
      const nl = cd.getUint16(p + 28, true), xl = cd.getUint16(p + 30, true), cl = cd.getUint16(p + 32, true);
      const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nl));
      // pola ZIP64 w „extra”, tylko dla wartości ustawionych na 0xffffffff
      for (let x = p + 46 + nl, end = x + xl; x + 4 <= end;){
        const id = cd.getUint16(x, true), len = cd.getUint16(x + 2, true);
        if (id === 0x0001){
          let q = x + 4;
          if (uncomp === 0xffffffff){ uncomp = u64(cd, q); q += 8; }
          if (comp === 0xffffffff){ comp = u64(cd, q); q += 8; }
          if (off === 0xffffffff){ off = u64(cd, q); }
        }
        x += 4 + len;
      }
      out.push({name, method, comp, uncomp, off, encrypted: !!(flags & 1), dir: name.endsWith('/')});
      p += 46 + nl + xl + cl;
    }
    return out;
  }

  async function text(file, entry){
    if (entry.encrypted) throw new Error('Archiwum jest zaszyfrowane hasłem. Wrzuć niezaszyfrowany eksport.');
    const lh = await read(file, entry.off, 30);
    if (lh.getUint32(0, true) !== SIG_LOCAL) throw new Error('Uszkodzony plik w archiwum: ' + entry.name);
    const start = entry.off + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
    const blob = file.slice(start, start + entry.comp);
    if (entry.method === 0) return blob.text();
    if (entry.method === 8) return new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    throw new Error('Nieobsługiwana kompresja w pliku ' + entry.name);
  }

  return {supported, list, text};
})();
