// Local mock of the Cloudinary Upload API (upload + destroy) for automated tests: no request ever leaves the machine.
// Point the SDK at it with CLOUDINARY_URL=cloudinary://<key>:<secret>@<cloud>?upload_prefix=http://127.0.0.1:<port>.
// It verifies the SDK's request signature (proves the configured secret signs every call without being sent),
// records every request, keeps uploaded bytes in memory and supports failure injection.
import { createHash } from "node:crypto";
import http from "node:http";

function parseMultipart(body, contentType) {
  const boundary = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType ?? "");
  if (!boundary) return { fields: {}, file: null };
  const delimiter = Buffer.from(`--${boundary[1] ?? boundary[2]}`);
  const fields = {}; let file = null; let start = body.indexOf(delimiter);
  while (start !== -1) {
    const next = body.indexOf(delimiter, start + delimiter.length);
    if (next === -1) break;
    const part = body.subarray(start + delimiter.length + 2, next - 2); // strip CRLF after delimiter and before next
    const split = part.indexOf("\r\n\r\n");
    if (split !== -1) {
      const headers = part.subarray(0, split).toString("utf8");
      const content = part.subarray(split + 4);
      const name = /name="([^"]+)"/.exec(headers)?.[1];
      if (name === "file") file = Buffer.from(content);
      else if (name) fields[name] = content.toString("utf8");
    }
    start = next;
  }
  return { fields, file };
}

function sniffFormat(bytes) {
  if (bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return "png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "jpg";
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") return "webp";
  if (bytes.toString("latin1", 0, 3) === "GIF") return "gif";
  if (bytes.toString("latin1", 4, 12).startsWith("ftypavi")) return "avif";
  if (/<svg[\s>]/i.test(bytes.toString("utf8", 0, 2048))) return "svg";
  if (bytes.toString("latin1", 0, 5) === "%PDF-") return "pdf";
  return "bin";
}

/** Cloudinary request signature: sha1 of the sorted signed params + api_secret (SDK default algorithm). */
function expectedSignature(fields, secret) {
  const unsigned = new Set(["file", "api_key", "signature", "resource_type", "cloud_name", "signature_algorithm"]);
  const payload = Object.keys(fields).filter((key) => !unsigned.has(key) && fields[key] !== "").sort().map((key) => `${key}=${fields[key]}`).join("&");
  return createHash("sha1").update(payload + secret).digest("hex");
}

export async function startMockCloudinary({ cloud, apiKey, apiSecret, port = 0 }) {
  const assets = new Map(); // "<resource>/<type>/<public_id>" → { bytes, format, version }
  const requests = [];
  const failures = []; // { action: "upload"|"destroy", match: RegExp, status, times }
  let version = 1700000000;
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const send = (status, json) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(json)); };
      if (req.method === "GET") {
        // Admin API resource lookup (basic auth with the API key and secret) and signed private downloads.
        const url = new URL(req.url ?? "/", "http://mock.local");
        const resource = /^\/v1_1\/([^/]+)\/resources\/(image|raw)\/([^/]+)\/(.+)$/.exec(url.pathname);
        const download = /^\/v1_1\/([^/]+)\/(image|raw)\/download$/.exec(url.pathname);
        if (resource) {
          const [, requestCloud, resourceType, type, encodedId] = resource;
          const publicId = decodeURIComponent(encodedId);
          requests.push({ action: "resource", cloud: requestCloud, resourceType, type, publicId });
          const basic = `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}`;
          if (requestCloud !== cloud || req.headers.authorization !== basic) return send(401, { error: { message: "Invalid credentials" } });
          const asset = assets.get(`${resourceType}/${type}/${publicId}`);
          if (!asset) return send(404, { error: { message: "Resource not found" } });
          return send(200, { public_id: publicId, resource_type: resourceType, type, format: asset.format ?? "", bytes: asset.bytes.length, version: asset.version });
        }
        if (download) {
          const [, requestCloud, resourceType] = download;
          const params = Object.fromEntries(url.searchParams.entries());
          requests.push({ action: "download", cloud: requestCloud, resourceType, publicId: params.public_id, type: params.type });
          if (requestCloud !== cloud || params.api_key !== apiKey) return send(401, { error: { message: "Invalid credentials" } });
          if (params.signature !== expectedSignature(params, apiSecret)) return send(401, { error: { message: "Invalid Signature" } });
          if (Number(params.expires_at) * 1000 < Date.now()) return send(401, { error: { message: "Expired" } });
          const asset = assets.get(`${resourceType}/${params.type}/${params.public_id}`);
          if (!asset) return send(404, { error: { message: "Resource not found" } });
          res.writeHead(200, { "content-type": "application/octet-stream", "content-length": String(asset.bytes.length) });
          return res.end(asset.bytes);
        }
        return send(404, { error: { message: "Not found" } });
      }
      const route = /^\/v1_1\/([^/]+)\/(image|raw|video|auto)\/(upload|destroy)$/.exec(req.url ?? "");
      if (req.method !== "POST" || !route) return send(404, { error: { message: "Not found" } });
      const [, requestCloud, resourceType, action] = route;
      const { fields, file } = parseMultipart(Buffer.concat(chunks), req.headers["content-type"]);
      const record = { action, cloud: requestCloud, resourceType, fields: { ...fields }, fileBytes: file?.length ?? 0, signatureValid: false };
      requests.push(record);
      if (requestCloud !== cloud || fields.api_key !== apiKey) return send(401, { error: { message: "Invalid credentials" } });
      if (fields.api_secret !== undefined) return send(400, { error: { message: "api_secret must never be sent" } });
      record.signatureValid = fields.signature === expectedSignature(fields, apiSecret);
      if (!record.signatureValid) return send(401, { error: { message: "Invalid Signature" } });
      const type = fields.type || "upload";
      const publicId = fields.public_id;
      const assetKey = `${resourceType}/${type}/${publicId}`;
      const failure = failures.find((item) => item.action === action && item.match.test(publicId ?? "") && item.times > 0);
      if (failure) { failure.times -= 1; return send(failure.status, { error: { message: "Injected failure" } }); }
      if (action === "destroy") {
        const existed = assets.delete(assetKey);
        return send(200, { result: existed ? "ok" : "not found" });
      }
      if (!file || !publicId) return send(400, { error: { message: "Missing file or public_id" } });
      const existing = assets.get(assetKey);
      // The SDK sends booleans as "0"/"1".
      if (existing && (fields.overwrite === "0" || fields.overwrite === "false")) return send(200, { public_id: publicId, resource_type: resourceType, type, existing: true, version: existing.version });
      const format = resourceType === "raw" ? undefined : sniffFormat(file);
      version += 1;
      assets.set(assetKey, { bytes: file, format, version });
      const fileName = resourceType === "raw" ? publicId : `${publicId}.${format}`;
      return send(200, {
        public_id: publicId, version, resource_type: resourceType, type, format, bytes: file.length,
        secure_url: `https://res.cloudinary.com/${cloud}/${resourceType}/${type}/v${version}/${fileName}`,
        url: `http://res.cloudinary.com/${cloud}/${resourceType}/${type}/v${version}/${fileName}`,
      });
    });
  });
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  const address = server.address();
  return {
    port: address.port,
    uploadPrefix: `http://127.0.0.1:${address.port}`,
    assets, requests,
    failNext(action, match, { status = 500, times = 1 } = {}) { failures.push({ action, match, status, times }); },
    clearFailures() { failures.length = 0; },
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

