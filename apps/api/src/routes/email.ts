// Marketing unsubscribe. The link in the mail carries an HMAC-signed token (no login needed, no expiry).
//   GET  /v1/email/unsubscribe?t=…   a confirmation page with one button. GET never changes state (mail scanners prefetch links).
//   POST /v1/email/unsubscribe?t=…   withdraws marketing_email consent. Also the RFC 8058 one-click target named in the
//                                    List-Unsubscribe-Post header (body: List-Unsubscribe=One-Click).
// The reply is identical for a genuine token whether or not an account exists. Absent secret = routes not registered (404).
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Database } from '../db.ts';
import { ApiError } from '../errors.ts';
import { esc } from '../email/layout.ts';
import { verifyUnsubscribeToken } from '../email/render.ts';

const page = (body: string) => `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Hủy đăng ký thư từ Vioi</title></head>
<body style="margin:0;background:#F5F3EA;font-family:'Be Vietnam Pro',-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#252925"><main style="max-width:480px;margin:48px auto;padding:0 20px;line-height:1.65">
<p style="font-size:28px;font-weight:800;letter-spacing:-1px;color:#193C32;margin:0 0 24px">vioi<span style="color:#8DBE36">.</span></p>${body}</main></body></html>`;

export function emailRoutes(app: FastifyInstance, { db, secret, rate }: { db: Database; secret: string | null; rate: (req: FastifyRequest) => void | Promise<void> }) {
  if (!secret) return;
  void app.register(async inst => {
    // one-click clients post application/x-www-form-urlencoded; nothing is read from the body
    inst.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string', bodyLimit: 1024 }, (_req, _body, done) => done(null, {}));
    const token = (req: FastifyRequest) => {
      const t = (req.query as { t?: unknown }).t;
      return typeof t === 'string' ? verifyUnsubscribeToken(secret, t) : null;
    };
    inst.get('/v1/email/unsubscribe', async (req, reply) => {
      await rate(req);
      const t = (req.query as { t?: string }).t;
      reply.type('text/html; charset=utf-8');
      if (!token(req) || typeof t !== 'string') return reply.code(400).send(page('<h1 style="font-size:22px">Liên kết không hợp lệ</h1><p>Liên kết hủy đăng ký này không dùng được. Bạn có thể tắt thư tổng kết trong phần Cài đặt của ứng dụng Vioi.</p>'));
      return reply.send(page(`<h1 style="font-size:22px">Hủy đăng ký thư tổng kết?</h1><p>Bạn sẽ không nhận thêm thư tổng kết và thư giới thiệu từ Vioi. Các thư về bảo mật và tài khoản vẫn được gửi khi cần.</p>
<form method="post" action="/v1/email/unsubscribe?t=${esc(t)}"><button type="submit" style="background:#8DBE36;color:#193C32;border:0;border-radius:10px;padding:14px 26px;font:inherit;font-weight:600;cursor:pointer">Hủy đăng ký</button></form>`));
    });
    inst.post('/v1/email/unsubscribe', async (req, reply) => {
      await rate(req);
      const email = token(req);
      if (!email) throw new ApiError(400, 'invalid_token');
      await db.tx(null, q => q.query('select mail_unsubscribe($1)', [email]));
      reply.type('text/html; charset=utf-8');
      return reply.send(page('<h1 style="font-size:22px">Đã hủy đăng ký</h1><p>Bạn sẽ không nhận thêm thư tổng kết từ Vioi. Nếu đổi ý, bạn có thể bật lại trong phần Cài đặt của ứng dụng.</p>'));
    });
  });
}
